/**
 * ReceivablesSummary Feature Component
 *
 * Compact receivables card for the console status rail: what is still owed,
 * the charges by status, and the accounts not in good standing.
 */
import { createResource, For, Show, type Component } from 'solid-js';
import { query } from '../../platform/bff/bff';
import { formatCredits, LEDGER_QUERY, outstanding, STANDING_COLOR, STATUS_COLOR, tallyByStatus, type LedgerData } from '../shared/ledger';

const wrap = { background: '#0e1226', color: '#dfe4ff', 'border-radius': '12px', padding: '16px', 'font-family': 'system-ui, sans-serif' };

export type ReceivablesSummaryProps = Record<string, never>;

export const ReceivablesSummary: Component<ReceivablesSummaryProps> = () => {
  const [ledger] = createResource(() => query<LedgerData>(LEDGER_QUERY));

  const failure = (): string => {
    const err: unknown = ledger.error;
    return err instanceof Error ? err.message : String(err);
  };

  return (
    <div style={wrap}>
      <h3 style={{ margin: '0 0 8px', 'font-size': '14px' }}>Receivables</h3>
      <Show when={!ledger.error} fallback={<p style={{ color: '#c33b4e', 'font-size': '12px' }}>Receivables unavailable: {failure()}</p>}>
        <Show when={ledger()} fallback={<p style={{ color: '#5d6690', 'font-size': '12px' }}>Reading the ledger…</p>}>
          {(data) => (
            <>
              <p style={{ margin: '0 0 10px' }}>
                <strong style={{ 'font-size': '20px', 'font-variant-numeric': 'tabular-nums' }}>{formatCredits(outstanding(data().charges))}</strong>{' '}
                <span style={{ color: '#8b93b5', 'font-size': '12px' }}>outstanding</span>
              </p>
              <div style={{ display: 'flex', 'flex-wrap': 'wrap', gap: '6px', 'margin-bottom': '12px' }}>
                <For each={Object.entries(tallyByStatus(data().charges))}>
                  {([status, t]) => (
                    <span
                      title={formatCredits(t.cents)}
                      style={{ border: `1px solid ${STATUS_COLOR[status] ?? '#5d6690'}`, color: STATUS_COLOR[status] ?? '#8b93b5', 'border-radius': '999px', padding: '2px 8px', 'font-size': '10px', 'font-weight': 700 }}
                    >
                      {`${status} · ${t.count}`}
                    </span>
                  )}
                </For>
              </div>
              <Show when={data().accounts.some((a) => a.standing !== 'GOOD')}>
                <p style={{ margin: '0 0 4px', color: '#5d6690', 'font-size': '11px', 'text-transform': 'uppercase', 'letter-spacing': '0.05em' }}>Not in good standing</p>
                <ul style={{ margin: '0', padding: '0', 'list-style': 'none' }}>
                  <For each={data().accounts.filter((a) => a.standing !== 'GOOD')}>
                    {(a) => (
                      <li style={{ display: 'flex', 'justify-content': 'space-between', gap: '8px', 'font-size': '12px', padding: '2px 0' }}>
                        <span>{a.displayName}</span>
                        <span style={{ color: STANDING_COLOR[a.standing] ?? '#8b93b5', 'font-variant-numeric': 'tabular-nums' }}>{formatCredits(a.balanceCents, a.currency)}</span>
                      </li>
                    )}
                  </For>
                </ul>
              </Show>
            </>
          )}
        </Show>
      </Show>
    </div>
  );
};

export default ReceivablesSummary;
