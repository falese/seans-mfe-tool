/**
 * @jest-environment jsdom
 *
 * QwikRemoteMFE Tests (ADR-132)
 *
 * The runtime imports no Qwik: the generated, optimizer-compiled
 * `qwik-host.tsx` hands it a `mount` function (QwikBindings), and this suite
 * drives the class through a stand-in with the same contract. A real Qwik
 * component cannot run here — its `$` boundaries only exist after the Qwik
 * optimizer has split the module, which Jest has no transform for. What runs
 * real Qwik is the generated MFE's own Vitest suite (`qwik-host.test.tsx`)
 * and the browser proof recorded in ADR-132.
 */

import { QwikRemoteMFE, type QwikBindings, type QwikFallback, type QwikMount } from '../qwik-remote-mfe';
import { TelemetryCapture, ContextBuilder } from './test-harness';
import type { DSLManifest } from '@seans-mfe/dsl';
import type { Context } from '../base-mfe';

type Props = Record<string, unknown>;
/** The stand-in's component: props in, markup out. Throws to simulate a render error. */
type FakeComponent = (props: Props) => string;

interface Calls {
  mounts: number;
  updates: number;
  unmounts: number;
}

/**
 * A stand-in for the generated host: same contract as the real `mountQwik`.
 * Mount renders, update re-renders in place (state survives), a throw goes to
 * onError and whatever it returns is shown instead.
 */
function fakeQwik(calls: Calls): QwikBindings {
  return {
    mount: async (element, component, props, onError) => {
      calls.mounts += 1;
      const C = component as FakeComponent;
      const paint = (p: Props): void => {
        try {
          element.innerHTML = C(p);
        } catch (error) {
          const fb: QwikFallback = onError(error);
          element.innerHTML =
            'html' in fb ? fb.html : (fb.component as FakeComponent)({ error });
        }
      };
      paint(props);
      const handle: QwikMount = {
        update: (next) => {
          calls.updates += 1;
          paint(next);
        },
        unmount: () => {
          calls.unmounts += 1;
          element.innerHTML = '';
        },
      };
      return handle;
    },
  };
}

class TestQwikRemoteMFE extends QwikRemoteMFE {
  constructor(
    manifest: DSLManifest,
    deps: Record<string, unknown>,
    private components: Record<string, unknown>,
    protected readonly qwik: QwikBindings,
  ) {
    super(manifest, deps);
  }

  protected async loadDomainComponent(name: string): Promise<unknown> {
    return this.components[name];
  }

  /** Expose the protected shared map for assertion. */
  shared(): Record<string, unknown> {
    return this.getSharedDependencies();
  }
}

function buildManifest(): DSLManifest {
  return {
    name: 'test-qwik-remote',
    version: '1.0.0',
    type: 'remote',
    language: 'typescript',
    framework: 'qwik',
    bundler: 'vite',
    remoteEntry: 'http://localhost:3301/remoteEntry.js',
    capabilities: [
      { load: { type: 'platform' } },
      { render: { type: 'platform' } },
      { Greeter: { type: 'domain', description: 'Greets the user' } },
      { Other: { type: 'domain', description: 'Another component' } },
    ],
  } as unknown as DSLManifest;
}

function ctx(inputs: Record<string, unknown> = {}): Context {
  return new ContextBuilder().withInputs(inputs).build();
}

const Greeter: FakeComponent = (p) => `<p>Hello ${String(p.name)}</p>`;
const Other: FakeComponent = () => '<p>other</p>';
const Boom: FakeComponent = () => {
  throw new Error('kaboom <script>');
};

function addHost(id = 'host'): HTMLElement {
  const el = document.createElement('div');
  el.id = id;
  document.body.appendChild(el);
  return el;
}

async function loaded(
  components: Record<string, unknown>,
  calls: Calls = { mounts: 0, updates: 0, unmounts: 0 },
  telemetry = new TelemetryCapture(),
) {
  const mfe = new TestQwikRemoteMFE(buildManifest(), { telemetry }, components, fakeQwik(calls));
  const result = await (mfe as unknown as { doLoad(c: Context): Promise<{ status: string }> }).doLoad(ctx());
  expect(result.status).toBe('loaded');
  return mfe;
}

function render(mfe: QwikRemoteMFE, inputs: Record<string, unknown>) {
  return (mfe as unknown as { doRender(c: Context): Promise<{ status: string; error?: Error }> }).doRender(
    ctx(inputs),
  );
}

describe('QwikRemoteMFE', () => {
  beforeEach(() => {
    document.body.innerHTML = '';
    jest.spyOn(console, 'error').mockImplementation(() => undefined);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('shares nothing — each Qwik remote carries its own core', async () => {
    // A Qwik container is self-contained (its own q:container root, its own
    // lazy chunks resolved relative to its own build), so there is no
    // singleton for a host to provide — the opposite of React and Solid.
    const mfe = await loaded({});
    expect((mfe as TestQwikRemoteMFE).shared()).toEqual({});
  });

  it('mounts the component into the container with its props', async () => {
    const calls = { mounts: 0, updates: 0, unmounts: 0 };
    const host = addHost();
    const mfe = await loaded({ Greeter }, calls);

    const result = await render(mfe, { component: 'Greeter', containerId: 'host', props: { name: 'Ada' } });

    expect(result.status).toBe('rendered');
    expect(host.textContent).toBe('Hello Ada');
    expect(calls.mounts).toBe(1);
  });

  it('updates props in place on a re-render of the same component — no remount', async () => {
    const calls = { mounts: 0, updates: 0, unmounts: 0 };
    const host = addHost();
    const mfe = await loaded({ Greeter }, calls);

    await render(mfe, { component: 'Greeter', containerId: 'host', props: { name: 'Ada' } });
    await render(mfe, { component: 'Greeter', containerId: 'host', props: { name: 'Grace' } });

    expect(host.textContent).toBe('Hello Grace');
    expect(calls).toEqual({ mounts: 1, updates: 1, unmounts: 0 });
  });

  it('remounts when a different component renders into the container', async () => {
    const calls = { mounts: 0, updates: 0, unmounts: 0 };
    const host = addHost();
    const mfe = await loaded({ Greeter, Other }, calls);

    await render(mfe, { component: 'Greeter', containerId: 'host', props: { name: 'Ada' } });
    await render(mfe, { component: 'Other', containerId: 'host' });

    expect(host.textContent).toBe('other');
    expect(calls).toEqual({ mounts: 2, updates: 0, unmounts: 1 });
  });

  it('remounts onto the new element when the container id comes to name a fresh element', async () => {
    const calls = { mounts: 0, updates: 0, unmounts: 0 };
    const first = addHost();
    const mfe = await loaded({ Greeter }, calls);
    await render(mfe, { component: 'Greeter', containerId: 'host', props: { name: 'Ada' } });

    first.remove();
    const second = addHost();
    await render(mfe, { component: 'Greeter', containerId: 'host', props: { name: 'Ada' } });

    expect(second.textContent).toBe('Hello Ada');
    expect(calls).toEqual({ mounts: 2, updates: 0, unmounts: 1 });
  });

  it('unmount() tears the mount down; a second unmount is a no-op', async () => {
    const calls = { mounts: 0, updates: 0, unmounts: 0 };
    const host = addHost();
    const mfe = await loaded({ Greeter }, calls);
    await render(mfe, { component: 'Greeter', containerId: 'host', props: { name: 'Ada' } });

    mfe.unmount('host');
    expect(host.textContent).toBe('');
    expect(() => mfe.unmount('host')).not.toThrow();
    expect(calls.unmounts).toBe(1);
  });

  it('contains a render-time throw: escaped default fallback plus render-fallback-applied telemetry', async () => {
    const telemetry = new TelemetryCapture();
    const host = addHost();
    const mfe = await loaded({ Greeter: Boom }, undefined, telemetry);

    const result = await render(mfe, { component: 'Greeter', containerId: 'host' });

    expect(result.status).toBe('rendered');
    const alert = host.querySelector('[role="alert"]');
    expect(alert?.textContent).toContain('kaboom <script>');
    expect(host.querySelector('script')).toBeNull();
    const fallback = telemetry.getEvents().find((e) => e.name === 'render-fallback-applied');
    expect(fallback?.metadata).toEqual(expect.objectContaining({ fallbackType: 'default' }));
  });

  it('hands the host an MFE-provided ./ErrorBoundary expose when the container has one', async () => {
    const telemetry = new TelemetryCapture();
    const host = addHost();
    const MfeFallback: FakeComponent = (p) => `custom: ${(p.error as Error).message}`;
    const mfe = await loaded({ Greeter: Boom }, undefined, telemetry);
    (mfe as unknown as { container: unknown }).container = {
      init: async () => undefined,
      get: async (m: string) => {
        if (m !== './ErrorBoundary') throw new Error('not exposed');
        return () => ({ default: MfeFallback });
      },
    };

    await render(mfe, { component: 'Greeter', containerId: 'host' });

    expect(host.textContent).toContain('custom: kaboom');
    const fallback = telemetry.getEvents().find((e) => e.name === 'render-fallback-applied');
    expect(fallback?.metadata).toEqual(expect.objectContaining({ fallbackType: 'mfe-provided' }));
  });

  it('reports a missing DOM container as a render error', async () => {
    const mfe = await loaded({ Greeter });
    const result = await render(mfe, { component: 'Greeter', containerId: 'nope' });
    expect(result.status).toBe('error');
    expect(result.error?.message).toMatch(/#nope not found/);
  });

  it('reports a failed mount as a render error rather than an empty slot', async () => {
    addHost();
    class Failing extends TestQwikRemoteMFE {}
    const mfe = new Failing(buildManifest(), {}, { Greeter }, {
      mount: async () => {
        throw new Error('optimizer chunk 404');
      },
    });
    await (mfe as unknown as { doLoad(c: Context): Promise<unknown> }).doLoad(ctx());
    const result = await render(mfe, { component: 'Greeter', containerId: 'host' });
    expect(result.status).toBe('error');
    expect(result.error?.message).toMatch(/optimizer chunk 404/);
  });
});
