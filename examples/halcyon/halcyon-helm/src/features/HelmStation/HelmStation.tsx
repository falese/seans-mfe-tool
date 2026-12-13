/**
 * HelmStation — where the ship points and how hard she is pushed.
 *
 * Click the rose to order a heading; the throttle is a share of what the
 * engines can give, and that depends on engineering's allocation — the
 * `maxSpeed` readout is the helm's view of that argument. Read through the
 * `helm` named query, refetched on `halcyon.dirty.helm` (ADR-132).
 */
import { For, Show, createSignal, type Component } from 'solid-js';
import { mfe } from '../../platform/base-mfe/bootstrap';
import { mutate } from '../../platform/bff/bff';
import { createMfeQuery } from './create-mfe-query';
import { callHeading, headingFromPoint, normalize, onRose } from './helm-model';

interface Helm {
  getHelm: { x: number; y: number; heading: number; targetHeading: number; speed: number; throttle: number; maxSpeed: number };
}
interface Answer {
  accepted: boolean;
  applyAtTick?: number | null;
  reason?: string | null;
}

const HELM = /* GraphQL */ `{ getHelm { x y heading targetHeading speed throttle maxSpeed } }`;
const COURSE = /* GraphQL */ `mutation($h: Float!, $t: Float!) { setCourse(input: { heading: $h, throttle: $t }) { accepted applyAtTick reason } }`;

const SIZE = 200;
const C = SIZE / 2;
const THROTTLES = [0, 0.25, 0.5, 0.75, 1];

const btn = (on: boolean) => ({
  background: on ? '#2b6cb0' : '#14203a',
  color: '#dbe6ff',
  border: '1px solid #2a3a5c',
  'border-radius': '6px',
  padding: '4px 8px',
  font: 'inherit',
  'font-size': '12px',
  cursor: 'pointer',
  'white-space': 'nowrap',
});

export type HelmStationProps = Record<string, never>;

export const HelmStation: Component<HelmStationProps> = () => {
  const helm = createMfeQuery<Helm>(mfe, 'helm', HELM);
  const [reply, setReply] = createSignal<Answer | null>(null);
  const h = () => helm.data()?.getHelm;

  const course = (heading: number, throttle: number) => {
    mutate<{ setCourse: Answer }>(COURSE, { h: normalize(heading), t: throttle })
      .then((r) => setReply(r.setCourse))
      .catch((e: unknown) => setReply({ accepted: false, reason: e instanceof Error ? e.message : String(e) }));
  };

  const clickRose = (e: MouseEvent) => {
    const svg = e.currentTarget as SVGSVGElement;
    const box = svg.getBoundingClientRect();
    const scale = SIZE / (box.width || SIZE);
    const heading = headingFromPoint((e.clientX - box.left) * scale - C, (e.clientY - box.top) * scale - C);
    course(heading, h()?.throttle ?? 0.5);
  };

  return (
    <section data-testid="helm" style={{ display: 'grid', gap: '10px', color: '#dbe6ff', 'font-family': 'ui-monospace, Menlo, monospace', 'font-size': '12px' }}>
      <h2 style={{ margin: 0, 'font-size': '11px', 'letter-spacing': '2px', color: '#6b7da3' }}>HELM</h2>

      <svg viewBox={`0 0 ${SIZE} ${SIZE}`} style={{ width: '100%', 'max-width': `${SIZE}px`, 'justify-self': 'center', cursor: 'crosshair' }} onClick={clickRose}>
        <circle cx={C} cy={C} r={C - 4} fill="#050912" stroke="#1d2a44" />
        <For each={[0, 90, 180, 270]}>
          {(d) => {
            const p = onRose(d, C - 16, C, C);
            return (
              <text x={p.x} y={p.y + 4} fill="#4b5b7d" font-size="11" text-anchor="middle">
                {callHeading(d)}
              </text>
            );
          }}
        </For>
        <Show when={h()}>
          {(cur) => (
            <>
              <line x1={C} y1={C} x2={onRose(cur().targetHeading, C - 28, C, C).x} y2={onRose(cur().targetHeading, C - 28, C, C).y} stroke="#e0b43c" stroke-dasharray="4 3" />
              <line x1={C} y1={C} x2={onRose(cur().heading, C - 28, C, C).x} y2={onRose(cur().heading, C - 28, C, C).y} stroke="#4fd1c5" stroke-width="3" />
            </>
          )}
        </Show>
        <circle cx={C} cy={C} r={4} fill="#4fd1c5" />
      </svg>

      <div style={{ display: 'flex', 'justify-content': 'space-between' }}>
        <span>
          Heading <strong data-testid="heading">{h() ? callHeading(h()!.heading) : '—'}</strong>
          <Show when={h() && normalize(h()!.heading) !== normalize(h()!.targetHeading)}>
            <span style={{ color: '#e0b43c' }}>{` → ${callHeading(h()!.targetHeading)}`}</span>
          </Show>
        </span>
        <span data-testid="speed">{h() ? `${h()!.speed.toFixed(2)} / ${h()!.maxSpeed.toFixed(2)} km/s` : '—'}</span>
      </div>

      <div style={{ display: 'flex', 'flex-wrap': 'wrap', gap: '4px', 'align-items': 'center' }}>
        <button style={btn(false)} onClick={() => course((h()?.targetHeading ?? 0) - 15, h()?.throttle ?? 0.5)}>◀ 15</button>
        <button style={btn(false)} onClick={() => course((h()?.targetHeading ?? 0) + 15, h()?.throttle ?? 0.5)}>15 ▶</button>
        <span style={{ flex: 1, 'min-width': '8px' }} />
        <For each={THROTTLES}>
          {(t) => (
            <button style={btn(h()?.throttle === t)} onClick={() => course(h()?.targetHeading ?? 0, t)}>
              {t === 0 ? 'All stop' : `${t * 100}%`}
            </button>
          )}
        </For>
      </div>

      <div data-testid="reply" style={{ 'min-height': '16px', color: reply()?.accepted ? '#3fbf8a' : '#e0b43c' }}>
        {reply() ? (reply()!.accepted ? `Aye — coming about on tick ${reply()!.applyAtTick ?? '?'}.` : reply()!.reason) : ''}
      </div>
      <Show when={helm.error()}>
        <div style={{ color: '#e5484d' }}>{`Helm sensors unavailable: ${helm.error()}`}</div>
      </Show>
    </section>
  );
};

export default HelmStation;
