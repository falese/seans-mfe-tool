/**
 * The ledger's shapes and the arithmetic both capabilities share.
 *
 * StellarLedger keeps money as integer cents plus a currency code; nothing
 * here converts to floating point until the final format.
 */

export interface Charge {
  chargeId: string;
  dockingRef: string;
  accountId: string;
  /** DOCKING_FEE | MASS_TARIFF | HAZMAT_SURCHARGE | LATE_DEPARTURE */
  chargeType: string;
  amountCents: number;
  currency: string;
  /** PENDING | PAID | DISPUTED | WAIVED */
  status: string;
}

export interface Account {
  accountId: string;
  displayName: string;
  /** OPERATOR | MERCHANT | CREW */
  accountType: string;
  /** GOOD | DELINQUENT | FROZEN */
  standing: string;
  balanceCents: number;
  currency: string;
}

export interface LedgerData {
  charges: Charge[];
  accounts: Account[];
}

/** One query for both capabilities — the BFF hoists each `{result, meta}` envelope to a plain list. */
export const LEDGER_QUERY = /* GraphQL */ `
  {
    charges { chargeId dockingRef accountId chargeType amountCents currency status }
    accounts { accountId displayName accountType standing balanceCents currency }
  }
`;

/** Statuses still owed: a disputed charge is unpaid until it is settled or waived. */
const OUTSTANDING = new Set(['PENDING', 'DISPUTED']);

/** "CR 4,800.00"; a negative balance reads "-CR 21,500.00". */
export function formatCredits(cents: number, currency = 'CR'): string {
  const abs = Math.abs(cents);
  const whole = Math.floor(abs / 100).toLocaleString('en-US');
  const frac = String(abs % 100).padStart(2, '0');
  return `${cents < 0 ? '-' : ''}${currency} ${whole}.${frac}`;
}

/** Sum of the charges still owed. */
export function outstanding(charges: Charge[]): number {
  return charges.filter((c) => OUTSTANDING.has(c.status)).reduce((sum, c) => sum + c.amountCents, 0);
}

export interface AccountGroup {
  accountId: string;
  account: Account | undefined;
  charges: Charge[];
  outstandingCents: number;
}

/** Charges by the account billed, most outstanding first. A charge whose account the ledger lacks is kept, not dropped. */
export function groupByAccount(charges: Charge[], accounts: Account[]): AccountGroup[] {
  const byId = new Map(accounts.map((a) => [a.accountId, a]));
  const groups = new Map<string, AccountGroup>();
  for (const c of charges) {
    const g = groups.get(c.accountId) ?? { accountId: c.accountId, account: byId.get(c.accountId), charges: [], outstandingCents: 0 };
    g.charges.push(c);
    groups.set(c.accountId, g);
  }
  for (const g of groups.values()) g.outstandingCents = outstanding(g.charges);
  return [...groups.values()].sort((a, b) => b.outstandingCents - a.outstandingCents || a.accountId.localeCompare(b.accountId));
}

/** Count and amount per status, in first-seen order. */
export function tallyByStatus(charges: Charge[]): Record<string, { count: number; cents: number }> {
  const tally: Record<string, { count: number; cents: number }> = {};
  for (const c of charges) {
    const t = (tally[c.status] ??= { count: 0, cents: 0 });
    t.count += 1;
    t.cents += c.amountCents;
  }
  return tally;
}

export const STATUS_COLOR: Record<string, string> = { PENDING: '#d9a514', DISPUTED: '#c33b4e', PAID: '#2e9e6b', WAIVED: '#5d6690' };
export const STANDING_COLOR: Record<string, string> = { GOOD: '#2e9e6b', DELINQUENT: '#c33b4e', FROZEN: '#6fa8dc' };
