/**
 * @jest-environment jsdom
 * @jest-environment-options {"customExportConditions": ["browser", "development"]}
 *
 * SolidRemoteMFE Tests (ADR-130)
 *
 * Runs against the REAL solid-js, not a mock — injected, as the generated
 * mfe.ts injects it, because the runtime itself imports no Solid. The React and Angular suites mock
 * their framework because neither can be driven without a compiler step here;
 * Solid can — `createComponent` and `render` are plain functions, and a
 * component is a function returning a DOM node. A mock would only assert that
 * we called the functions we wrote; the real thing asserts the mount works.
 *
 * `customExportConditions: browser` matters: under jest's default `node`
 * condition `solid-js/web` resolves to the SSR build, whose `render` is a
 * no-op that throws on the client path.
 */

import { createComponent, createRenderEffect, ErrorBoundary, onCleanup } from 'solid-js';
import { render as solidRender } from 'solid-js/web';
import { createStore, reconcile } from 'solid-js/store';
import { SolidRemoteMFE, type SolidBindings } from '../solid-remote-mfe';
import { TelemetryCapture, ContextBuilder } from './test-harness';
import type { DSLManifest } from '@seans-mfe/dsl';
import type { Context } from '../base-mfe';

/** What the generated mfe.ts hands the runtime: the MFE's own Solid. */
const SOLID: SolidBindings = { createComponent, ErrorBoundary, render: solidRender, createStore, reconcile };

type Props = Record<string, unknown>;

class TestSolidRemoteMFE extends SolidRemoteMFE {
  protected readonly solid = SOLID;

  constructor(
    manifest: DSLManifest,
    deps: Record<string, unknown>,
    private components: Record<string, unknown>,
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
    name: 'test-solid-remote',
    version: '1.0.0',
    type: 'remote',
    language: 'typescript',
    framework: 'solid',
    bundler: 'rspack',
    remoteEntry: 'http://localhost:3201/remoteEntry.js',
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

/** A Solid component without JSX: reads `props.name` reactively. */
function makeGreeter(calls: { created: number; cleaned: number }) {
  return (props: Props): Node => {
    calls.created += 1;
    onCleanup(() => {
      calls.cleaned += 1;
    });
    const p = document.createElement('p');
    p.setAttribute('data-testid', 'greeter');
    createRenderEffect(() => {
      p.textContent = `Hello ${String(props.name)}`;
    });
    return p;
  };
}

function addHost(id = 'host'): HTMLElement {
  const el = document.createElement('div');
  el.id = id;
  document.body.appendChild(el);
  return el;
}

async function loaded(components: Record<string, unknown>, telemetry = new TelemetryCapture()) {
  const mfe = new TestSolidRemoteMFE(buildManifest(), { telemetry }, components);
  const result = await (mfe as unknown as { doLoad(c: Context): Promise<{ status: string }> }).doLoad(ctx());
  expect(result.status).toBe('loaded');
  return mfe;
}

function render(mfe: SolidRemoteMFE, inputs: Record<string, unknown>) {
  return (mfe as unknown as { doRender(c: Context): Promise<{ status: string; error?: Error }> }).doRender(
    ctx(inputs),
  );
}

describe('SolidRemoteMFE', () => {
  beforeEach(() => {
    document.body.innerHTML = '';
    jest.spyOn(console, 'error').mockImplementation(() => undefined);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('shares solid-js and its two subpaths as singletons', async () => {
    const mfe = await loaded({});
    const shared = (mfe as TestSolidRemoteMFE).shared();
    // A subpath is a separate share-scope key: sharing only 'solid-js' lets a
    // host and a remote each bundle their own 'solid-js/web', and two copies
    // of the reactive runtime silently stop tracking each other's signals.
    expect(Object.keys(shared).sort()).toEqual(['solid-js', 'solid-js/store', 'solid-js/web']);
    for (const entry of Object.values(shared)) {
      expect(entry).toEqual(expect.objectContaining({ singleton: true }));
    }
  });

  it('mounts the component into the container with its props', async () => {
    const calls = { created: 0, cleaned: 0 };
    const host = addHost();
    const mfe = await loaded({ Greeter: makeGreeter(calls) });

    const result = await render(mfe, { component: 'Greeter', containerId: 'host', props: { name: 'Ada' } });

    expect(result.status).toBe('rendered');
    expect(host.textContent).toBe('Hello Ada');
    expect(calls.created).toBe(1);
  });

  it('updates props in place on a re-render of the same component — no remount', async () => {
    const calls = { created: 0, cleaned: 0 };
    const host = addHost();
    const mfe = await loaded({ Greeter: makeGreeter(calls) });

    await render(mfe, { component: 'Greeter', containerId: 'host', props: { name: 'Ada' } });
    await render(mfe, { component: 'Greeter', containerId: 'host', props: { name: 'Grace' } });

    expect(host.textContent).toBe('Hello Grace');
    // The whole point of a Solid mount: the component function ran once and
    // its fine-grained effect did the update. Remounting would show 2 and 1.
    expect(calls.created).toBe(1);
    expect(calls.cleaned).toBe(0);
  });

  it('drops a prop that the re-render no longer passes', async () => {
    const host = addHost();
    const Shows = (props: Props): Node => {
      const span = document.createElement('span');
      createRenderEffect(() => {
        span.textContent = props.extra === undefined ? 'none' : String(props.extra);
      });
      return span;
    };
    const mfe = await loaded({ Greeter: Shows });

    await render(mfe, { component: 'Greeter', containerId: 'host', props: { extra: 'x' } });
    expect(host.textContent).toBe('x');
    await render(mfe, { component: 'Greeter', containerId: 'host', props: {} });
    expect(host.textContent).toBe('none');
  });

  it('disposes and remounts when a different component renders into the container', async () => {
    const greeter = { created: 0, cleaned: 0 };
    const host = addHost();
    const Other = (): Node => document.createTextNode('other');
    const mfe = await loaded({ Greeter: makeGreeter(greeter), Other });

    await render(mfe, { component: 'Greeter', containerId: 'host', props: { name: 'Ada' } });
    await render(mfe, { component: 'Other', containerId: 'host' });

    expect(host.textContent).toBe('other');
    expect(greeter.cleaned).toBe(1);
  });

  it('remounts onto the new element when the container id comes to name a fresh element', async () => {
    const calls = { created: 0, cleaned: 0 };
    const first = addHost();
    const mfe = await loaded({ Greeter: makeGreeter(calls) });
    await render(mfe, { component: 'Greeter', containerId: 'host', props: { name: 'Ada' } });

    // The LayoutManager re-provides a slot with a fresh container under the same id.
    first.remove();
    const second = addHost();
    await render(mfe, { component: 'Greeter', containerId: 'host', props: { name: 'Ada' } });

    expect(second.textContent).toBe('Hello Ada');
    expect(calls.cleaned).toBe(1);
    expect(calls.created).toBe(2);
  });

  it('unmount() disposes the root and empties the container', async () => {
    const calls = { created: 0, cleaned: 0 };
    const host = addHost();
    const mfe = await loaded({ Greeter: makeGreeter(calls) });
    await render(mfe, { component: 'Greeter', containerId: 'host', props: { name: 'Ada' } });

    mfe.unmount('host');

    expect(calls.cleaned).toBe(1);
    expect(host.textContent).toBe('');
    // Idempotent: a second unmount of the same container is a no-op.
    expect(() => mfe.unmount('host')).not.toThrow();
  });

  it('contains a render-time throw: default fallback markup plus render-fallback-applied telemetry', async () => {
    const telemetry = new TelemetryCapture();
    const host = addHost();
    const Boom = (): Node => {
      throw new Error('kaboom <script>');
    };
    const mfe = await loaded({ Greeter: Boom }, telemetry);

    const result = await render(mfe, { component: 'Greeter', containerId: 'host' });

    // The mount succeeded; the user sees a contained fallback (ADR-044).
    expect(result.status).toBe('rendered');
    const alert = host.querySelector('[role="alert"]');
    expect(alert?.textContent).toContain('kaboom <script>');
    expect(host.querySelector('script')).toBeNull();
    const fallback = telemetry.getEvents().find((e) => e.name === 'render-fallback-applied');
    expect(fallback?.metadata).toEqual(expect.objectContaining({ fallbackType: 'default' }));
  });

  it('renders an MFE-provided ./ErrorBoundary expose when the container has one', async () => {
    const telemetry = new TelemetryCapture();
    const host = addHost();
    const Boom = (): Node => {
      throw new Error('kaboom');
    };
    const MfeFallback = (props: Props): Node =>
      document.createTextNode(`custom: ${(props.error as Error).message}`);
    const mfe = await loaded({ Greeter: Boom }, telemetry);
    (mfe as unknown as { container: unknown }).container = {
      init: async () => undefined,
      get: async (m: string) => {
        if (m !== './ErrorBoundary') throw new Error('not exposed');
        return () => ({ default: MfeFallback });
      },
    };

    await render(mfe, { component: 'Greeter', containerId: 'host' });

    expect(host.textContent).toBe('custom: kaboom');
    const fallback = telemetry.getEvents().find((e) => e.name === 'render-fallback-applied');
    expect(fallback?.metadata).toEqual(expect.objectContaining({ fallbackType: 'mfe-provided' }));
  });

  it('mounts with the Solid it is given — one reactive runtime, whoever installed the package', async () => {
    // The runtime is staged into an MFE as a file: dependency, which npm
    // symlinks. An `import('solid-js')` inside it then resolves through the
    // symlink to whatever Solid sits beside the runtime's real path, not the
    // MFE's — two reactive runtimes, and prop updates that never arrive.
    // Injection is the fix; this pins that the injected render is the one used.
    const host = addHost();
    const render = jest.fn(SOLID.render);
    class Injected extends TestSolidRemoteMFE {
      protected readonly solid = { ...SOLID, render };
    }
    const mfe = new Injected(buildManifest(), {}, { Greeter: makeGreeter({ created: 0, cleaned: 0 }) });
    await (mfe as unknown as { doLoad(c: Context): Promise<unknown> }).doLoad(ctx());
    await (mfe as unknown as { doRender(c: Context): Promise<unknown> }).doRender(
      ctx({ component: 'Greeter', containerId: 'host', props: { name: 'Ada' } }),
    );
    expect(render).toHaveBeenCalledTimes(1);
    expect(host.textContent).toBe('Hello Ada');
  });

  it('reports a missing DOM container as a render error', async () => {
    const mfe = await loaded({ Greeter: makeGreeter({ created: 0, cleaned: 0 }) });
    const result = await render(mfe, { component: 'Greeter', containerId: 'nope' });
    expect(result.status).toBe('error');
    expect(result.error?.message).toMatch(/#nope not found/);
  });
});
