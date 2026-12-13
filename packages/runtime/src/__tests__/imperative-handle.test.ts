/**
 * createImperativeHandle (ADR-056) — the MFE-side port, framework-neutral:
 * it drives only the neutral lifecycle and hands the host a mount/unmount.
 */
import { createImperativeHandle, type MountableLifecycle } from '../imperative-handle';

function fakeMfe() {
  const calls: unknown[][] = [];
  const mfe: MountableLifecycle & { calls: unknown[][] } = {
    calls,
    async load(ctx) { calls.push(['load', ctx]); },
    async render(ctx) {
      const inputs = (ctx as { inputs: { containerId: string; props: unknown } }).inputs;
      calls.push(['render', inputs.containerId, inputs.props]);
    },
    async destroy() { calls.push(['destroy']); },
  };
  return mfe;
}

describe('createImperativeHandle', () => {
  it('produces an imperative-dom handle tagged with framework', () => {
    const handle = createImperativeHandle(fakeMfe(), { framework: 'react' });
    expect(handle.kind).toBe('imperative-dom');
    expect(handle.framework).toBe('react');
    expect(typeof handle.mount).toBe('function');
  });

  it('assigns an id to an element without one, renders into it, unmounts via destroy', async () => {
    const mfe = fakeMfe();
    const el: { id?: string; appendChild: () => void } = { appendChild: () => undefined };
    const unmount = await createImperativeHandle(mfe, { mfeReady: Promise.resolve() }).mount(el, {
      props: { level: 2 },
    });

    expect(el.id).toMatch(/^mfe-mount-/);
    expect(mfe.calls).toContainEqual(['render', el.id, { level: 2 }]);
    expect(mfe.calls.some((c) => c[0] === 'load')).toBe(false); // mfeReady ⇒ no redundant load

    await unmount();
    expect(mfe.calls).toContainEqual(['destroy']);
  });

  it('unmounts THIS element through unmount(containerId) when the MFE has one — not the whole MFE', async () => {
    // Every remote class (React, Angular, Solid, Qwik) implements
    // unmount(containerId) and none implements destroy(), so a handle that only
    // called destroy?.() tore nothing down: the slot kept its DOM and the root
    // stayed alive. One MFE instance serves every slot it is mounted in, so the
    // teardown has to be per element.
    const unmounted: string[] = [];
    const destroyed: string[] = [];
    const mfe: MountableLifecycle = {
      async render() { /* drawn */ },
      unmount(containerId: string) { unmounted.push(containerId); },
      async destroy() { destroyed.push('all'); },
    };
    const handle = createImperativeHandle(mfe, { mfeReady: Promise.resolve() });
    const a = await handle.mount({ id: 'slot-a', appendChild: () => undefined });
    const b = await handle.mount({ id: 'slot-b', appendChild: () => undefined });

    await a();
    expect(unmounted).toEqual(['slot-a']);
    await b();
    expect(unmounted).toEqual(['slot-a', 'slot-b']);
    expect(destroyed).toEqual([]);
  });

  it('preserves an existing element id', async () => {
    const mfe = fakeMfe();
    await createImperativeHandle(mfe, { mfeReady: Promise.resolve() }).mount({
      id: 'slot-7',
      appendChild: () => undefined,
    });
    expect(mfe.calls).toContainEqual(['render', 'slot-7', {}]);
  });

  it('awaits mfeReady before rendering and does not call load itself', async () => {
    const order: string[] = [];
    const ready = Promise.resolve().then(() => { order.push('ready'); });
    const mfe: MountableLifecycle = {
      async load() { order.push('load'); },
      async render() { order.push('render'); },
    };
    await createImperativeHandle(mfe, { mfeReady: ready }).mount({ id: 'x', appendChild: () => undefined });
    expect(order).toEqual(['ready', 'render']);
  });

  it('renders the default capability when the host selects none', async () => {
    const seen: Record<string, unknown>[] = [];
    const mfe: MountableLifecycle = {
      async render(ctx) { seen.push((ctx as { inputs: Record<string, unknown> }).inputs); },
    };
    await createImperativeHandle(mfe, {
      mfeReady: Promise.resolve(),
      defaultCapability: 'PlayGame',
    }).mount({ id: 'slot', appendChild: () => undefined }, { props: { difficulty: 3 } });

    // doRender reads inputs.component (== capability name); capability also passed forward.
    expect(seen[0]).toEqual({
      containerId: 'slot',
      component: 'PlayGame',
      capability: 'PlayGame',
      props: { difficulty: 3 },
    });
  });

  it('renders the host-selected capability, overriding the default (multi-capability MFE)', async () => {
    const seen: Record<string, unknown>[] = [];
    const mfe: MountableLifecycle = {
      async render(ctx) { seen.push((ctx as { inputs: Record<string, unknown> }).inputs); },
    };
    const handle = createImperativeHandle(mfe, {
      mfeReady: Promise.resolve(),
      defaultCapability: 'PlayGame',
    });
    await handle.mount({ id: 's1', appendChild: () => undefined }, { capability: 'ShowCover' });

    expect(seen[0]).toMatchObject({ component: 'ShowCover', capability: 'ShowCover' });
  });

  it('omits capability inputs entirely when neither default nor selection is given', async () => {
    const seen: Record<string, unknown>[] = [];
    const mfe: MountableLifecycle = {
      async render(ctx) { seen.push((ctx as { inputs: Record<string, unknown> }).inputs); },
    };
    await createImperativeHandle(mfe, { mfeReady: Promise.resolve() }).mount({
      id: 'bare',
      appendChild: () => undefined,
    });
    expect(seen[0]).toEqual({ containerId: 'bare', props: {} });
  });

  it('loads on demand when no mfeReady is given', async () => {
    const mfe = fakeMfe();
    await createImperativeHandle(mfe).mount({ id: 'y', appendChild: () => undefined });
    expect(mfe.calls.some((c) => c[0] === 'load')).toBe(true);
    expect(mfe.calls.some((c) => c[0] === 'render')).toBe(true);
  });
});
