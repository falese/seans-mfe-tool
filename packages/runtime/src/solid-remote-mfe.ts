/// <reference lib="dom" />
/**
 * SolidRemoteMFE — Solid/rspack adapter over BaseRemoteMFE (ADR-130).
 *
 * All framework-neutral lifecycle (load / render / manifest introspection /
 * capability handlers / control-plane messaging) lives in BaseRemoteMFE, with
 * telemetry checkpoint names identical to RemoteMFE and AngularRemoteMFE. This
 * file supplies only what is Solid-specific (ADR-036):
 *   • getSharedDependencies() — solid-js and its subpaths for the MF scope
 *   • mountComponent()        — render() under an ErrorBoundary, with the MFE's Solid
 *   • unmount()               — call the root's dispose()
 *
 * One behaviour differs from the React lane, deliberately. React re-renders
 * by calling root.render() again; the equivalent in Solid would be to dispose
 * and remount, which reruns the component function and throws away every
 * signal it created. Instead each mount holds its props in a store, and a
 * re-render of the same component into the same element reconciles the new
 * props into it — the component's fine-grained effects do the update, which
 * is how a Solid component expects its props to change.
 *
 * The runtime imports no Solid. The generated mfe.ts passes the MFE's own
 * `solid-js` exports in as `solid` (SolidBindings). The runtime reaches an
 * MFE as a `file:` dependency, which npm symlinks, and a dynamic import of solid-js
 * from inside it resolves through the symlink to whatever Solid sits beside
 * the runtime's real path — a second reactive runtime, whose store the MFE's
 * components never track. A second React is a loud error; a second Solid is
 * props that silently stop updating. Injection makes the instance the MFE's
 * by construction, wherever the runtime was installed from — the same move
 * error-boundary.ts makes by taking React as a parameter.
 *
 * Implements:
 * - REQ-RUNTIME-001: Load capability with atomic entry/mount/enable-render
 * - REQ-RUNTIME-004: Render capability with component awareness
 * - REQ-RUNTIME-012: Telemetry emission at all checkpoints
 */

import { BaseRemoteMFE } from './base-remote-mfe';
import { defaultFallbackHTML, type FallbackType } from './error-boundary';
import { SystemError } from '@seans-mfe/contracts';

/**
 * The solid-js exports the runtime mounts with, supplied by the MFE (see the
 * file header). Structural, so this package needs no Solid types to compile;
 * the real exports satisfy it, which the template-typecheck gate proves
 * against a fresh scaffold.
 */
export interface SolidBindings {
  /** Solid's `createComponent` (solid-js). */
  createComponent(component: unknown, props: Record<string, unknown>): unknown;
  /** Solid's `ErrorBoundary` (solid-js). */
  ErrorBoundary: unknown;
  /** Solid's `render` (solid-js/web). */
  render(code: () => unknown, element: Element): () => void;
  /**
   * Solid's `createStore` (solid-js/store). The setter is opaque here: its real
   * type is an overload set no single signature can be assigned from.
   */
  createStore(value: Record<string, unknown>): readonly [Record<string, unknown>, unknown];
  /** Solid's `reconcile` (solid-js/store). */
  reconcile(value: Record<string, unknown>): unknown;
}

/** One live Solid root in one container. */
interface SolidMount {
  dispose(): void;
  element: Element;
  component: unknown;
  setProps(next: Record<string, unknown>): void;
}

export abstract class SolidRemoteMFE extends BaseRemoteMFE {
  /** The MFE's own Solid (see the file header). The generated mfe.ts provides it. */
  protected abstract readonly solid: SolidBindings;

  /** Live roots keyed by containerId — reconciled on re-render, disposed on unmount. */
  private mounts: Map<string, SolidMount> = new Map();

  /**
   * Shared dependencies for Module Federation.
   *
   * `solid-js/web` and `solid-js/store` are separate share-scope keys, not
   * covered by sharing `solid-js`. A host and a remote that each bundle their
   * own `solid-js/web` run two reactive runtimes, and a signal created in one
   * is never tracked by the other — no error, just updates that stop arriving.
   */
  protected getSharedDependencies(): Record<string, unknown> {
    const entry = { singleton: true, requiredVersion: '~1.9.9' };
    return {
      'solid-js': { ...entry },
      'solid-js/web': { ...entry },
      'solid-js/store': { ...entry },
    };
  }

  /**
   * Resolve an MFE-supplied fallback component from the federated container.
   * An optional expose — most MFEs ship none, and that is not an error (#247).
   */
  private async resolveMfeFallback(): Promise<unknown> {
    if (!this.container) return undefined;
    try {
      const factory = await this.container.get('./ErrorBoundary');
      if (typeof factory !== 'function') return undefined;
      const module = factory();
      const resolved = (module as { default?: unknown })?.default ?? module;
      return typeof resolved === 'function' ? resolved : undefined;
    } catch {
      return undefined;
    }
  }

  /**
   * Mount a Solid component into the container via solid-js/web render().
   *
   * Same component, same element → reconcile props into the existing store.
   * Anything else → dispose the old root and mount a fresh one.
   */
  protected async mountComponent(
    Component: unknown,
    props: Record<string, unknown>,
    containerId: string,
  ): Promise<unknown> {
    if (typeof document === 'undefined') {
      throw new SystemError('[SolidRemoteMFE] mountComponent called outside a browser environment');
    }

    const element = (document as Document).getElementById(containerId);
    if (!element) {
      throw new SystemError(`[SolidRemoteMFE] DOM container #${containerId} not found`);
    }

    const existing = this.mounts.get(containerId);
    if (existing && existing.element === element && existing.component === Component) {
      existing.setProps(props);
      return element;
    }
    if (existing) this.unmount(containerId);

    const solid = this.solid;
    const [state, setStateOpaque] = solid.createStore({ ...props });
    // The one place the opaque setter is narrowed: called with a reconcile()
    // result, which is how Solid replaces a store's contents wholesale.
    const setState = setStateOpaque as (update: unknown) => void;

    // Contain render-time failures within this root so a crashing remote shows
    // a fallback instead of an empty slot (ADR-044). Solid's ErrorBoundary
    // catches throws from the component body and from its effects.
    const mfeFallback = await this.resolveMfeFallback();
    const fallbackType: FallbackType = mfeFallback ? 'mfe-provided' : 'default';
    const fallback = (error: unknown): unknown => {
      console.error('[SolidRemoteMFE] render error in remote component', error);
      this.emitTelemetry('render-fallback-applied', 'render', 'main', 'error', {
        metadata: {
          error: error instanceof Error ? error.message : String(error),
          fallbackType,
        },
      });
      if (mfeFallback) return solid.createComponent(mfeFallback, { error });
      const box = (document as Document).createElement('div');
      box.innerHTML = defaultFallbackHTML(error);
      return box.firstChild;
    };

    element.innerHTML = '';
    const dispose = solid.render(
      () =>
        solid.createComponent(solid.ErrorBoundary, {
          fallback,
          get children() {
            return solid.createComponent(Component, state);
          },
        }),
      element,
    );

    this.mounts.set(containerId, {
      dispose,
      element,
      component: Component,
      // reconcile() rather than a merge, so a prop the host stopped passing is
      // removed instead of lingering from the previous render.
      setProps: (next) => setState(solid.reconcile({ ...next })),
    });
    return element;
  }

  /**
   * Dispose the Solid root mounted in this container and empty it. Runs every
   * onCleanup the component registered. Safe to call twice.
   */
  public unmount(containerId: string): void {
    const mount = this.mounts.get(containerId);
    if (!mount) return;
    mount.dispose();
    this.mounts.delete(containerId);
  }
}
