/**
 * TariffLedger Feature Component
 *
 * Every StellarLedger tariff charge, grouped by the account it is billed to,
 * filterable by status. Accounts with the most still owed come first; a charge
 * billed to an account the ledger has no record of is shown as such.
 */
import { createMemo, createResource, createSignal, For, Show, type Component } from 'solid-js';
import { query } from '../../platform/bff/bff';
import { formatCredits, groupByAccount, LEDGER_QUERY, STANDING_COLOR, STATUS_COLOR, type LedgerData } from '../shared/ledger';

const STATUSES = ['ALL', 'PENDING', 'DISPUTED', 'PAID', 'WAIVED'];
const LABEL: Record<string, string> = { DOCKING_FEE: 'Docking fee', MASS_TARIFF: 'Mass tariff', HAZMAT_SURCHARGE: 'Hazmat surcharge', LATE_DEPARTURE: 'Late departure' };

const wrap = { background: '#0e1226', color: '#dfe4ff', 'border-radius': '12px', padding: '20px', 'font-family': 'system-ui, sans-serif' };
const group = { border: '1px solid #1c2340', 'border-radius': '10px', padding: '12px', 'margin-bottom': '12px' };
const control = { background: '#141a33', color: '#dfe4ff', border: '1px solid #1c2340', 'border-radius': '6px', padding: '5px 6px', 'font-size': '12px' };

export type TariffLedgerProps = Record<string, never>;

export const TariffLedger: Component<TariffLedgerProps> = () => {
  const [ledger] = createResource(() => query<LedgerData>(LEDGER_QUERY));
  const [status, setStatus] = createSignal('ALL');

  const groups = createMemo(() => {
    // Reading an errored resource throws; the memo is eager, so look before reading.
    if (ledger.state !== 'ready') return [];
    const data = ledger();
    const shown = status() === 'ALL' ? data.charges : data.charges.filter((c) => c.status === status());
    return groupByAccount(shown, data.accounts);
  });

  const failure = (): string => {
    const err: unknown = ledger.error;
    return err instanceof Error ? err.message : String(err);
  };

  return (
    <div style={wrap}>
      <Show when={!ledger.error} fallback={<p style={{ color: '#c33b4e' }}>Ledger unavailable: {failure()}</p>}>
        <Show when={ledger()} fallback={<p style={{ color: '#5d6690' }}>Reading the ledger…</p>}>
          <div style={{ display: 'flex', 'justify-content': 'space-between', 'align-items': 'baseline', 'margin-bottom': '12px' }}>
            <div>
              <h2 style={{ margin: '0 0 4px', 'font-size': '18px' }}>💳 Tariff Ledger</h2>
              <p style={{ margin: '0', color: '#5d6690', 'font-size': '12px' }}>StellarLedger charges · by account billed</p>
            </div>
            <label style={{ display: 'flex', 'align-items': 'center', gap: '6px', 'font-size': '12px', color: '#8b93b5' }}>
              Status
              <select value={status()} onChange={(e) => setStatus(e.currentTarget.value)} style={control}>
                <For each={STATUSES}>{(s) => <option value={s}>{s === 'ALL' ? 'All' : s}</option>}</For>
              </select>
            </label>
          </div>
          <Show when={groups().length > 0} fallback={<p style={{ color: '#5d6690', 'font-size': '12px' }}>No charge matches.</p>}>
            <For each={groups()}>
              {(g) => (
                <section style={group} data-account={g.accountId}>
                  <div style={{ display: 'flex', 'justify-content': 'space-between', 'align-items': 'baseline', 'margin-bottom': '6px', gap: '8px' }}>
                    <strong style={{ 'font-size': '13px' }}>{g.account ? g.account.displayName : `${g.accountId} · no account record`}</strong>
                    <Show when={g.account}>
                      {(a) => <span style={{ color: STANDING_COLOR[a().standing] ?? '#8b93b5', 'font-weight': 700, 'font-size': '10px' }}>{a().standing}</span>}
                    </Show>
                    <span style={{ 'margin-left': 'auto', 'font-size': '12px', color: '#8b93b5' }}>{`${formatCredits(g.outstandingCents)} outstanding`}</span>
                  </div>
                  <ul style={{ margin: '0', padding: '0', 'list-style': 'none' }}>
                    <For each={g.charges}>
                      {(c) => (
                        <li style={{ display: 'grid', 'grid-template-columns': '90px 90px 1fr auto 70px', gap: '8px', 'font-size': '12px', padding: '3px 0' }}>
                          <span>{c.chargeId}</span>
                          <span style={{ color: '#8b93b5' }}>{c.dockingRef}</span>
                          <span>{LABEL[c.chargeType] ?? c.chargeType}</span>
                          <span style={{ 'font-variant-numeric': 'tabular-nums' }}>{formatCredits(c.amountCents, c.currency)}</span>
                          <span style={{ color: STATUS_COLOR[c.status] ?? '#8b93b5', 'font-weight': 700, 'font-size': '10px', 'text-align': 'right' }}>{c.status}</span>
                        </li>
                      )}
                    </For>
                  </ul>
                </section>
              )}
            </For>
          </Show>
        </Show>
      </Show>
    </div>
  );
};

export default TariffLedger;
