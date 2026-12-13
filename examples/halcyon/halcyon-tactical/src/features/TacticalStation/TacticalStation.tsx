/**
 * TacticalStation — the plot, the target lock, the guns and the shields.
 *
 * Three named queries — plot, weapons, shields — each refetched when the
 * simulation reports its slice changed (ADR-132). Orders go to the
 * simulation through this MFE's BFF; the officer's answer is shown as given,
 * refusals included.
 */
import React, { useState } from 'react';
import { useMfeQuery } from '@seans-mfe-tool/runtime/react';
import { mfe } from '../../platform/base-mfe/bootstrap';
import { mutate } from '../../platform/bff/bff';
import { PLOT_RADIUS_KM, PLOT_SIZE, alongBearing, beamArcPath, toPlot } from './plot-model';

type Facing = 'fore' | 'starboard' | 'aft' | 'port';

interface Contact {
  id: string;
  kind: 'unknown' | 'cruiser' | 'torpedo';
  allegiance: 'hostile' | 'ours';
  identified: boolean;
  x: number;
  y: number;
  heading: number;
  range: number;
  bearing: number;
  shields: number | null;
  hull: number | null;
}
interface Plot {
  getContacts: { ship: { x: number; y: number; heading: number }; contacts: Contact[] };
}
interface Weapons {
  getWeapons: {
    beamCharge: number;
    beamsReady: boolean;
    torpedoes: number;
    target: string | null;
    targetRange: number | null;
    solution: boolean;
    solutionReason: string | null;
  };
}
interface Shields {
  getShields: Record<Facing, number> & { reinforce: Facing | null };
}
interface Answer {
  accepted: boolean;
  applyAtTick?: number | null;
  reason?: string | null;
}

const PLOT = /* GraphQL */ `{ getContacts { ship { x y heading } contacts { id kind allegiance identified x y heading range bearing shields hull } } }`;
const WEAPONS = /* GraphQL */ `{ getWeapons { beamCharge beamsReady torpedoes target targetRange solution solutionReason } }`;
const SHIELDS = /* GraphQL */ `{ getShields { fore starboard aft port reinforce } }`;

const FACINGS: Facing[] = ['fore', 'starboard', 'aft', 'port'];

const panel: React.CSSProperties = { background: '#0a1120', border: '1px solid #1d2a44', borderRadius: 8, padding: 10 };
const btn = (enabled: boolean, color = '#2b6cb0'): React.CSSProperties => ({
  background: enabled ? color : '#14203a',
  color: enabled ? '#fff' : '#6b7da3',
  border: '1px solid #2a3a5c',
  borderRadius: 6,
  padding: '6px 12px',
  font: 'inherit',
  fontSize: 12,
  cursor: 'pointer',
});

function contactColor(c: Contact): string {
  if (c.allegiance === 'ours') return '#4fd1c5';
  return c.identified ? '#e5484d' : '#e0b43c';
}

export type TacticalStationProps = Record<string, never>;

export const TacticalStation: React.FC<TacticalStationProps> = () => {
  const plot = useMfeQuery<Plot>(mfe, 'plot', PLOT);
  const weapons = useMfeQuery<Weapons>(mfe, 'weapons', WEAPONS);
  const shields = useMfeQuery<Shields>(mfe, 'shields', SHIELDS);
  const [reply, setReply] = useState<Answer | null>(null);

  const order = (document: string, variables?: Record<string, unknown>) => {
    mutate<Record<string, Answer>>(document, variables)
      .then((r) => setReply(Object.values(r)[0] ?? null))
      .catch((e: unknown) => setReply({ accepted: false, reason: e instanceof Error ? e.message : String(e) }));
  };

  const p = plot.data?.getContacts;
  const w = weapons.data?.getWeapons;
  const s = shields.data?.getShields;
  const c = PLOT_SIZE / 2;

  return (
    <section data-testid="tactical" style={{ display: 'grid', gap: 10, color: '#dbe6ff', fontFamily: 'ui-monospace, Menlo, monospace', fontSize: 12 }}>
      <h2 style={{ margin: 0, fontSize: 11, letterSpacing: 2, color: '#6b7da3' }}>TACTICAL</h2>

      <svg
        data-testid="plot"
        viewBox={`0 0 ${PLOT_SIZE} ${PLOT_SIZE}`}
        style={{ width: '100%', maxWidth: PLOT_SIZE, justifySelf: 'center', background: '#050912', borderRadius: '50%' }}
      >
        {[5, 10, 15, PLOT_RADIUS_KM].map((km) => (
          <circle key={km} cx={c} cy={c} r={(km * c) / PLOT_RADIUS_KM} fill="none" stroke="#132038" />
        ))}
        {p && <path d={beamArcPath(p.ship.heading)} fill="rgba(79,209,197,0.08)" stroke="rgba(79,209,197,0.35)" />}
        {p && (
          <line x1={c} y1={c} x2={alongBearing(p.ship.heading, 2).x} y2={alongBearing(p.ship.heading, 2).y} stroke="#4fd1c5" strokeWidth={2} />
        )}
        <circle cx={c} cy={c} r={5} fill="#4fd1c5" />
        {p?.contacts.map((ct) => {
          const at = toPlot(ct, p.ship);
          const locked = w?.target === ct.id;
          const isTorpedo = ct.kind === 'torpedo';
          return (
            <g
              key={ct.id}
              data-contact={ct.id}
              style={{ cursor: isTorpedo ? 'default' : 'pointer' }}
              onClick={() => !isTorpedo && order('mutation($c: String) { setTarget(input: { contact: $c }) { accepted applyAtTick reason } }', { c: ct.id })}
            >
              {!isTorpedo && <circle data-hit={ct.id} cx={at.x} cy={at.y} r={16} fill="transparent" />}
              {isTorpedo ? (
                <circle cx={at.x} cy={at.y} r={2.5} fill={contactColor(ct)} />
              ) : (
                <rect x={at.x - 6} y={at.y - 6} width={12} height={12} fill="none" stroke={contactColor(ct)} strokeWidth={2} transform={`rotate(45 ${at.x} ${at.y})`} />
              )}
              {locked && <circle cx={at.x} cy={at.y} r={13} fill="none" stroke="#e5484d" strokeDasharray="4 3" />}
              {!isTorpedo && (
                <text
                  x={at.x > c ? at.x - 12 : at.x + 12}
                  y={Math.max(at.y - 8, 14)}
                  textAnchor={at.x > c ? 'end' : 'start'}
                  fill={contactColor(ct)}
                  fontSize={11}
                >
                  {`${ct.id} ${ct.identified ? ct.kind : '???'} ${ct.range.toFixed(1)}km`}
                </text>
              )}
            </g>
          );
        })}
      </svg>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
        <div style={panel}>
          <div style={{ color: '#6b7da3', marginBottom: 6 }}>WEAPONS</div>
          <div>Target: <span data-testid="target">{w?.target ?? 'none'}</span>{w?.targetRange != null && ` · ${w.targetRange} km`}</div>
          <div style={{ margin: '6px 0', height: 8, background: '#14203a', borderRadius: 4 }}>
            <div data-testid="beam-charge" style={{ width: `${w?.beamCharge ?? 0}%`, height: '100%', background: w?.beamsReady ? '#4fd1c5' : '#2b6cb0', borderRadius: 4 }} />
          </div>
          <div style={{ color: w?.solution ? '#3fbf8a' : '#6b7da3', minHeight: 16 }}>
            {w?.solution ? 'Firing solution.' : w?.solutionReason ?? ''}
          </div>
          <div style={{ display: 'flex', gap: 6, marginTop: 6 }}>
            <button style={btn(Boolean(w?.solution && w.beamsReady), '#c53030')} onClick={() => order('mutation { fireBeams { accepted applyAtTick reason } }')}>
              Fire beams
            </button>
            <button style={btn(Boolean(w && w.torpedoes > 0 && w.target), '#c05621')} onClick={() => order('mutation { fireTorpedo { accepted applyAtTick reason } }')}>
              {`Torpedo (${w?.torpedoes ?? 0})`}
            </button>
          </div>
        </div>

        <div style={panel}>
          <div style={{ color: '#6b7da3', marginBottom: 6 }}>SHIELDS</div>
          {FACINGS.map((f) => (
            <div key={f} style={{ display: 'grid', gridTemplateColumns: '70px 1fr 40px', alignItems: 'center', gap: 6, marginBottom: 4 }}>
              <button
                style={btn(s?.reinforce === f, '#2c7a7b')}
                onClick={() => order('mutation($f: MutationInputReinforceShieldInputFacing) { reinforceShield(input: { facing: $f }) { accepted applyAtTick reason } }', { f: s?.reinforce === f ? null : f })}
              >
                {f}
              </button>
              <div style={{ height: 6, background: '#14203a', borderRadius: 3 }}>
                <div data-facing={f} style={{ width: `${s?.[f] ?? 0}%`, height: '100%', background: (s?.[f] ?? 0) > 30 ? '#4fd1c5' : '#e5484d', borderRadius: 3 }} />
              </div>
              <span>{s?.[f] ?? '—'}</span>
            </div>
          ))}
        </div>
      </div>

      <div data-testid="reply" style={{ minHeight: 16, color: reply?.accepted ? '#3fbf8a' : '#e0b43c' }}>
        {reply && (reply.accepted ? `Aye, Captain — on tick ${reply.applyAtTick ?? '?'}.` : reply.reason)}
      </div>
    </section>
  );
};

export default TacticalStation;
