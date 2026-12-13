import { CHARGES, ACCOUNTS } from './fixtures';
import { formatCredits, groupByAccount, outstanding, tallyByStatus } from './ledger';

describe('ledger helpers', () => {
  it('formats integer cents as station credits', () => {
    expect(formatCredits(480000)).toBe('CR 4,800.00');
    expect(formatCredits(-2150000)).toBe('-CR 21,500.00');
    expect(formatCredits(0)).toBe('CR 0.00');
  });

  it('counts PENDING and DISPUTED charges as outstanding, PAID and WAIVED not', () => {
    expect(outstanding(CHARGES)).toBe(480000 + 150000 + 520000 + 90000);
  });

  it('groups charges by the account billed, most outstanding first, unknown accounts kept', () => {
    const groups = groupByAccount(CHARGES, ACCOUNTS);
    expect(groups.map((g) => [g.accountId, g.charges.length, g.outstandingCents])).toEqual([
      ['ACC-7001', 2, 630000],
      ['ACC-7002', 2, 610000],
      ['ACC-7999', 1, 0],
    ]);
    expect(groups.find((g) => g.accountId === 'ACC-7999')?.account).toBeUndefined();
  });

  it('tallies amount and count per charge status', () => {
    expect(tallyByStatus(CHARGES)).toEqual({
      PENDING: { count: 2, cents: 1000000 },
      DISPUTED: { count: 2, cents: 240000 },
      PAID: { count: 1, cents: 310000 },
    });
  });
});
