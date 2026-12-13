/**
 * BridgeConsole — the captain's chair.
 *
 * Alert condition, the engagement clock and the ship's log, read as named
 * queries so the simulation's `halcyon.dirty.status` / `halcyon.dirty.log`
 * state keys refetch them (ADR-132). The three stations are not this MFE's:
 * the control plane places them into the slots below.
 */
import React from 'react';
import { useMfeQuery } from '@seans-mfe-tool/runtime/react';
import { mfe } from '../../platform/base-mfe/bootstrap';
import { mutate } from '../../platform/bff/bff';
import { DeclaredSlot } from '../../slots';
import { ALERT_LOOK, LEVEL_COLOR, SPEEDS, missionClock, outcomeBanner, type LogEntry, type Status } from './bridge-model';

const STATUS = /* GraphQL */ `{ getStatus { tick paused speed outcome alert } }`;
const LOG = /* GraphQL */ `{ getLog { entries { tick level text } } }`;

export interface BridgeConsoleProps {
  provideSlot?: (slotId: string, element: HTMLElement | null) => void;
}

const panel: React.CSSProperties = {
  background: '#0d1424',
  border: '1px solid #1d2a44',
  borderRadius: 10,
  padding: 12,
  boxSizing: 'border-box',
};

const button = (active = false): React.CSSProperties => ({
  background: active ? '#2b6cb0' : '#14203a',
  color: '#dbe6ff',
  border: '1px solid #2a3a5c',
  borderRadius: 6,
  padding: '4px 10px',
  font: 'inherit',
  fontSize: 12,
  cursor: 'pointer',
});

/** An order to the clock; the answer comes back through the status refetch. */
function order(document: string, variables?: Record<string, unknown>): void {
  void mutate(document, variables).catch(() => undefined);
}

export const BridgeConsole: React.FC<BridgeConsoleProps> = ({ provideSlot }) => {
  const status = useMfeQuery<{ getStatus: Status }>(mfe, 'bridgeStatus', STATUS);
  const log = useMfeQuery<{ getLog: { entries: LogEntry[] } }>(mfe, 'shipsLog', LOG);

  const s = status.data?.getStatus;
  const look = ALERT_LOOK[s?.alert ?? 'normal'];
  const banner = s ? outcomeBanner(s.outcome) : null;

  return (
    <div
      data-testid="bridge"
      style={{
        display: 'grid',
        gridTemplateColumns: 'minmax(240px, 300px) 1fr minmax(280px, 340px)',
        gridTemplateRows: 'auto 1fr auto',
        gap: 12,
        minHeight: '92vh',
        padding: 12,
        boxSizing: 'border-box',
        background: '#070b14',
        color: '#dbe6ff',
        fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
      }}
    >
      <header style={{ ...panel, gridColumn: '1 / -1', display: 'flex', alignItems: 'center', gap: 16, borderColor: look.color }}>
        <strong style={{ fontSize: 18, letterSpacing: 3 }}>HALCYON</strong>
        <span data-testid="alert" style={{ color: look.color, fontWeight: 700, letterSpacing: 2 }}>{look.label}</span>
        <span data-testid="clock">{s ? missionClock(s.tick) : '—'}</span>
        {s?.paused && <span style={{ color: '#e0b43c' }}>PAUSED</span>}
        <span style={{ flex: 1 }} />
        <button
          style={button()}
          onClick={() => order('mutation($p: Boolean) { setClock(input: { paused: $p }) { accepted reason } }', { p: !s?.paused })}
        >
          {s?.paused ? 'Resume' : 'Pause'}
        </button>
        {SPEEDS.map((n) => (
          <button
            key={n}
            style={button(s?.speed === n)}
            onClick={() => order('mutation($n: Int) { setClock(input: { speed: $n }) { accepted reason } }', { n })}
          >
            {`${n}×`}
          </button>
        ))}
        <button style={button()} onClick={() => order('mutation { resetScenario(input: {}) { accepted } }')}>
          New engagement
        </button>
      </header>

      {banner && (
        <div data-testid="outcome" style={{ ...panel, gridColumn: '1 / -1', color: banner.color, fontSize: 16, textAlign: 'center' }}>
          {banner.text}
        </div>
      )}

      <DeclaredSlot id="helm" provideSlot={provideSlot} style={{ ...panel, minHeight: 280 }} />
      <DeclaredSlot id="tactical" provideSlot={provideSlot} style={{ ...panel, minHeight: 480 }} />
      <DeclaredSlot id="engineering" provideSlot={provideSlot} style={{ ...panel, minHeight: 280 }} />

      <section style={{ ...panel, gridColumn: '1 / -1', maxHeight: 180, overflowY: 'auto' }}>
        <h2 style={{ margin: '0 0 6px', fontSize: 11, letterSpacing: 2, color: '#6b7da3' }}>SHIP&apos;S LOG</h2>
        <ol data-testid="log" style={{ margin: 0, padding: 0, listStyle: 'none', fontSize: 12, lineHeight: 1.6 }}>
          {(log.data?.getLog.entries ?? []).map((e, i) => (
            <li key={`${e.tick}-${i}`} style={{ color: LEVEL_COLOR[e.level] }}>
              <span style={{ color: '#4b5b7d' }}>{missionClock(e.tick)} </span>
              {e.text}
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
};

export default BridgeConsole;
