/// <reference lib="dom" />
/**
 * QwikRemoteMFE — Qwik/Vite adapter over BaseRemoteMFE (ADR-132).
 *
 * All framework-neutral lifecycle (load / render / manifest introspection /
 * capability handlers / control-plane messaging) lives in BaseRemoteMFE, with
 * telemetry checkpoint names identical to the other lanes. This file supplies
 * only what is Qwik-specific (ADR-036):
 *   • getSharedDependencies() — nothing: a Qwik remote carries its own core
 *   • mountComponent()        — hand the component to the MFE's Qwik host
 *   • unmount()               — tear that host down
 *
 * The runtime cannot render Qwik itself, and that is not a choice. A Qwik
 * component is `component$(...)`, and the `$` is a boundary the Qwik
 * optimizer splits into lazily-loaded chunks at build time; JSX that has not
 * been through the optimizer does not run. The runtime is shipped as plain
 * compiled TypeScript and never sees the optimizer. So the MFE compiles its
 * own host — the generator-owned `src/platform/base-mfe/qwik-host.tsx`, built
 * by the MFE's Vite — and the generated mfe.ts injects its `mount` as `qwik`
 * (QwikBindings). The same seam the Solid lane uses for a different reason
 * (ADR-130 §6); here it is the only way the code can exist at all.
 *
 * Like Solid and unlike React, a re-render of the same component into the same
 * element updates props in place: the host keeps them in a Qwik store and the
 * component's signals do the update, so its local state survives.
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
 * What to show in place of a component whose render threw: markup, or an
 * MFE-provided Qwik component rendered with `{ error }`.
 */
export type QwikFallback = { html: string } | { component: unknown };

/** A live Qwik mount, as the MFE's host returns it. */
export interface QwikMount {
  /** Replace the component's props in place (a prop not passed is removed). */
  update(props: Record<string, unknown>): void;
  /** Run Qwik's cleanup and empty the element. */
  unmount(): void;
}

/**
 * The Qwik the runtime mounts with, supplied by the MFE (see the file header).
 * Structural, so this package needs no Qwik types to compile; the generated
 * host satisfies it, which the template-typecheck gate proves against a fresh
 * scaffold.
 */
export interface QwikBindings {
  /**
   * Render `component` into `element` with `props`. `onError` is called with
   * whatever the component's render threw and returns what to show instead.
   */
  mount(
    element: Element,
    component: unknown,
    props: Record<string, unknown>,
    onError: (error: unknown) => QwikFallback,
  ): Promise<QwikMount>;
}

/** One live Qwik mount in one container. */
interface Mounted {
  handle: QwikMount;
  element: Element;
  component: unknown;
}

export abstract class QwikRemoteMFE extends BaseRemoteMFE {
  /** The MFE's own compiled Qwik host (see the file header). The generated mfe.ts provides it. */
  protected abstract readonly qwik: QwikBindings;

  /** Live mounts keyed by containerId — updated on re-render, torn down on unmount. */
  private mounts: Map<string, Mounted> = new Map();

  /**
   * Shared dependencies for the federation scope: none.
   *
   * A Qwik remote is its own `q:container`, and its lazy chunks resolve
   * against its own build, so there is no singleton a host could provide and
   * no second-instance failure to prevent. Each remote bundles its core; two
   * Qwik remotes on one page share only qwikloader, which guards itself.
   */
  protected getSharedDependencies(): Record<string, unknown> {
    return {};
  }

  /**
   * Resolve an MFE-supplied fallback component from the container. An optional
   * expose — most MFEs ship none, and that is not an error (#247).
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
   * Mount a Qwik component into the container through the MFE's host.
   *
   * Same component, same element → update props in the existing mount.
   * Anything else → tear the old mount down and mount afresh.
   */
  protected async mountComponent(
    Component: unknown,
    props: Record<string, unknown>,
    containerId: string,
  ): Promise<unknown> {
    if (typeof document === 'undefined') {
      throw new SystemError('[QwikRemoteMFE] mountComponent called outside a browser environment');
    }

    const element = (document as Document).getElementById(containerId);
    if (!element) {
      throw new SystemError(`[QwikRemoteMFE] DOM container #${containerId} not found`);
    }

    const existing = this.mounts.get(containerId);
    if (existing && existing.element === element && existing.component === Component) {
      existing.handle.update({ ...props });
      return element;
    }
    if (existing) this.unmount(containerId);

    // Contain render-time failures within this mount so a crashing remote
    // shows a fallback instead of an empty slot (ADR-044). The host catches
    // with Qwik's useErrorBoundary and asks here what to show.
    const mfeFallback = await this.resolveMfeFallback();
    const fallbackType: FallbackType = mfeFallback ? 'mfe-provided' : 'default';
    const onError = (error: unknown): QwikFallback => {
      console.error('[QwikRemoteMFE] render error in remote component', error);
      this.emitTelemetry('render-fallback-applied', 'render', 'main', 'error', {
        metadata: {
          error: error instanceof Error ? error.message : String(error),
          fallbackType,
        },
      });
      return mfeFallback ? { component: mfeFallback } : { html: defaultFallbackHTML(error) };
    };

    element.innerHTML = '';
    const handle = await this.qwik.mount(element, Component, { ...props }, onError);
    this.mounts.set(containerId, { handle, element, component: Component });
    return element;
  }

  /** Tear down the Qwik mount in this container and empty it. Safe to call twice. */
  public unmount(containerId: string): void {
    const mount = this.mounts.get(containerId);
    if (!mount) return;
    mount.handle.unmount();
    this.mounts.delete(containerId);
  }
}
