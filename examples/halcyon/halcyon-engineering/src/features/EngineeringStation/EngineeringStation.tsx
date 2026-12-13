/**
 * EngineeringStation — the reactor's output is the ship's whole budget.
 *
 * Shields, weapons, engines and sensors share what is left after life
 * support; no allocation does everything. The engineer drafts a split here
 * and orders it; the simulation applies it next tick or refuses it in
 * character. Reads are named queries refetched on `halcyon.dirty.power` and
 * `halcyon.dirty.hull` (ADR-132).
 */
import React, { useEffect, useState } from 'react';
import { useMfeQuery } from '@seans-mfe-tool/runtime/react';
import { mfe } from '../../platform/base-mfe/bootstrap';
import { mutate } from '../../platform/bff/bff';
import { PRESETS, SYSTEMS, headroom, presetFor, withSystem, type Allocation } from './power-model';

interface Power {
  getPower: {
    capacity: number;
    lifeSupport: number;
    available: number;
    allocation: Allocation;
    delivered: Allocation;
    overload: boolean;
    heat: number;
    scram: number;
  };
}
interface Damage {
  getHull: { hull: number; systems: Allocation };
}
interface Answer {
  accepted: boolean;
  applyAtTick?: number | null;
  reason?: string | null;
}

const POWER = /* GraphQL */ `{ getPower { capacity lifeSupport available allocation { shields weapons engines sensors } delivered { shields weapons engines sensors } overload heat scram } }`;
const DAMAGE = /* GraphQL */ `{ getHull { hull systems { shields weapons engines sensors } } }`;

const COLORS: Record<keyof Allocation, string> = { shields: '#4fd1c5', weapons: '#e5484d', engines: '#e0b43c', sensors: '#9f7aea' };

const panel: React.CSSProperties = { background: '#0a1120', border: '1px solid #1d2a44', borderRadius: 8, padding: 10 };
const btn = (on = false, color = '#2b6cb0'): React.CSSProperties => ({
  background: on ? color : '#14203a',
  color: '#dbe6ff',
  border: '1px solid #2a3a5c',
  borderRadius: 6,
  padding: '5px 10px',
  font: 'inherit',
  fontSize: 12,
  cursor: 'pointer',
});

export type EngineeringStationProps = Record<string, never>;

export const EngineeringStation: React.FC<EngineeringStationProps> = () => {
  const power = useMfeQuery<Power>(mfe, 'power', POWER);
  const damage = useMfeQuery<Damage>(mfe, 'damage', DAMAGE);
  const p = power.data?.getPower;
  const h = damage.data?.getHull;

  // The draft follows the ship until the engineer touches it.
  const [draft, setDraft] = useState<Allocation | null>(null);
  const [editing, setEditing] = useState(false);
  const [reply, setReply] = useState<Answer | null>(null);
  useEffect(() => {
    if (p && !editing) setDraft(p.allocation);
  }, [p, editing]);

  const edit = (next: Allocation) => {
    setDraft(next);
    setEditing(true);
  };

  const order = (document: string, variables?: Record<string, unknown>, after?: () => void) => {
    mutate<Record<string, Answer>>(document, variables)
      .then((r) => {
        const answer = Object.values(r)[0] ?? null;
        setReply(answer);
        if (answer?.accepted) after?.();
      })
      .catch((e: unknown) => setReply({ accepted: false, reason: e instanceof Error ? e.message : String(e) }));
  };

  const available = p?.available ?? 0;
  const left = draft ? headroom(draft, available) : 0;

  return (
    <section data-testid="engineering" style={{ display: 'grid', gap: 10, color: '#dbe6ff', fontFamily: 'ui-monospace, Menlo, monospace', fontSize: 12 }}>
      <h2 style={{ margin: 0, fontSize: 11, letterSpacing: 2, color: '#6b7da3' }}>ENGINEERING</h2>

      <div style={panel}>
        <div style={{ display: 'flex', justifyContent: 'space-between' }}>
          <span>REACTOR</span>
          <span data-testid="budget" style={{ color: left < 0 ? '#e5484d' : '#6b7da3' }}>
            {p ? `${available} available · ${left >= 0 ? `${left} unassigned` : `${-left} over`}` : '—'}
          </span>
        </div>
        <div style={{ margin: '6px 0 2px', height: 8, background: '#14203a', borderRadius: 4 }}>
          <div data-testid="heat" style={{ width: `${Math.min(p?.heat ?? 0, 100)}%`, height: '100%', background: (p?.heat ?? 0) > 70 ? '#e5484d' : '#e0b43c', borderRadius: 4 }} />
        </div>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <span>{p?.scram ? <strong style={{ color: '#e5484d' }} data-testid="scram">{`SCRAM — restart in ${p.scram}s`}</strong> : `heat ${p?.heat ?? 0}`}</span>
          <button
            style={btn(p?.overload, '#c53030')}
            onClick={() => order('mutation($on: Boolean!) { setOverload(input: { on: $on }) { accepted applyAtTick reason } }', { on: !p?.overload })}
          >
            {p?.overload ? 'Overload ON' : 'Overload'}
          </button>
        </div>
      </div>

      <div style={panel}>
        {draft &&
          SYSTEMS.map((s) => (
            <label key={s} style={{ display: 'grid', gridTemplateColumns: '64px 1fr 34px 46px', alignItems: 'center', gap: 6, marginBottom: 4 }}>
              <span style={{ color: COLORS[s] }}>{s}</span>
              <input
                aria-label={s}
                type="range"
                min={0}
                max={Math.max(available, 1)}
                step={5}
                value={draft[s]}
                onChange={(e) => edit(withSystem(draft, s, Number(e.target.value)))}
              />
              <span>{draft[s]}</span>
              <span style={{ color: '#6b7da3' }} title="delivered after damage">{p ? `→${p.delivered[s]}` : ''}</span>
            </label>
          ))}
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 6 }}>
          {Object.entries(PRESETS).map(([name, shares]) => (
            <button key={name} style={btn()} onClick={() => edit(presetFor(shares, available))}>
              {name}
            </button>
          ))}
        </div>
        <div style={{ display: 'flex', gap: 6, marginTop: 8 }}>
          <button
            style={btn(editing, '#2f855a')}
            disabled={!draft}
            onClick={() => draft && order('mutation($a: AllocationInput) { setAllocation(input: $a) { accepted applyAtTick reason } }', { a: draft }, () => setEditing(false))}
          >
            Order allocation
          </button>
          {editing && (
            <button style={btn()} onClick={() => setEditing(false)}>
              Revert
            </button>
          )}
        </div>
      </div>

      <div style={panel}>
        <div>
          HULL <strong data-testid="hull" style={{ color: (h?.hull ?? 100) > 40 ? '#3fbf8a' : '#e5484d' }}>{h?.hull ?? '—'}</strong>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 4, marginTop: 4 }}>
          {SYSTEMS.map((s) => (
            <span key={s} data-system={s} style={{ color: (h?.systems[s] ?? 1) < 0.6 ? '#e0b43c' : '#6b7da3' }}>
              {`${s} ${h ? Math.round(h.systems[s] * 100) : '—'}%`}
            </span>
          ))}
        </div>
      </div>

      <div data-testid="reply" style={{ minHeight: 16, color: reply?.accepted ? '#3fbf8a' : '#e0b43c' }}>
        {reply && (reply.accepted ? `Aye — on tick ${reply.applyAtTick ?? '?'}.` : reply.reason)}
      </div>
    </section>
  );
};

export default EngineeringStation;
