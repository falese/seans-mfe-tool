/**
 * BaseMFE Abstract Class
 * Following REQ-054: BaseMFE Abstract Class Contract
 * Following REQ-042: Lifecycle Hook Execution Semantics
 * Following ADR-041: BaseMFE Abstract Base (Not Type Hierarchy)
 * Following REQ-RUNTIME-002: Shared Context Across All Phases
 * 
 * Universal base class for all MFE types (remote, bff, tool, agent).
 * MFE type determines generated code CONTENT in doCapability() methods.
 */

import type { DSLManifest, LifecycleHook, LifecycleHookEntry } from '@seans-mfe/dsl';
import { Context, ContextFactory, UserContext, TelemetryEvent } from './context';
import type { QueryInput } from './context';
import type { DaemonWebSocketClient } from './graphql-ws-client';
import {
  ValidationError as RuntimeValidationError,
  BusinessError,
  SystemError,
  MFE_LIFECYCLE_TRANSITIONS,
  MFE_LIFECYCLE_INITIAL_STATE,
  isValidLifecycleTransition,
  PLATFORM_CAPABILITY_SPECS,
  classifyHttpOutcome,
  stateKeyMatches,
} from '@seans-mfe/contracts';
import type { Resolution, MfeLifecycleState, PlatformCapabilitySpec } from '@seans-mfe/contracts';
import * as platformHandlerLibrary from './handlers';
import { withTimeout } from './timeout-wrapper';
import { withRetry, NO_RETRY } from './retry-wrapper';

// Re-export for convenience
export type { Context, UserContext, TelemetryEvent };
export type { DaemonWebSocketClient };

// The DI seam (ADR-079), the capability result types (ADR-041), and the
// capability descriptor/middleware machinery moved to focused modules. They are
// re-exported here so this module's public surface — and the runtime barrel
// that generated MFEs import from — is unchanged by the move.
export * from './mfe-dependencies';
export * from './capability-results';
export * from './capability-pipeline';
import type { BaseMFEDependencies, CapabilityLifecycleConfig } from './mfe-dependencies';
import type {
  LoadResult, RenderResult, HealthResult, DescribeResult, SchemaResult,
  QueryResult, EmitResult, ControlPlaneStateResult,
} from './capability-results';
import { runPipeline, CAPABILITY_DESCRIPTORS, PLATFORM_HANDLER_LIBRARY } from './capability-pipeline';

/** Receives each result of a named query: its first fetch and every refetch (ADR-132 §2). */
export type QueryResultListener = (result: QueryResult) => void;
import type { Middleware } from './capability-pipeline';


// =============================================================================
// State Machine Types (REQ-056)
// =============================================================================

/**
 * MFE lifecycle state. The states and their legal edges are defined once in
 * `@seans-mfe/contracts` (ADR-080); this is the runtime's name for the same
 * type, kept because generated MFEs and the runtime's public surface refer to
 * it as `MFEState`.
 */
export type MFEState = MfeLifecycleState;

/** Valid state transitions — the canonical table (ADR-042, ADR-080). */
export const VALID_TRANSITIONS: Readonly<Record<MFEState, readonly MFEState[]>> =
  MFE_LIFECYCLE_TRANSITIONS;

// =============================================================================
// BaseMFE Abstract Class
// =============================================================================

/**
 * Base class for all MFE implementations
 * 
 * Platform Responsibilities:
 * - Lifecycle orchestration (before → main → after/error hooks)
 * - State management and validation
 * - Telemetry emission on hook failures
 * - Error containment (contained flag)
 * - Handler invocation (platform.* and custom.*)
 * 
 * Developer Responsibilities:
 * - Implement abstract doCapability() methods
 * - Implement custom lifecycle handlers referenced in DSL
 */
/**
 * The error a capability's result reports, if it reports one: `{ status: 'error', error }`,
 * with `error` an Error or a `{ message }` record (LoadResult's). Undefined for success.
 */
function reportedFailure(value: unknown): Error | undefined {
  if (!value || typeof value !== 'object') return undefined;
  const v = value as { status?: unknown; error?: unknown };
  if (v.status !== 'error') return undefined;
  if (v.error instanceof Error) return v.error;
  const message = (v.error as { message?: unknown } | undefined)?.message;
  return new BusinessError(typeof message === 'string' ? message : 'capability reported an error', 'CAPABILITY_FAILED');
}

export abstract class BaseMFE {
  /** DSL manifest for this MFE */
  protected readonly manifest: DSLManifest;

  /** DI dependencies */
  protected readonly deps: BaseMFEDependencies;

  /** Current lifecycle state */
  protected state: MFEState = MFE_LIFECYCLE_INITIAL_STATE;

  /** State transition history (for debugging) */
  protected stateHistory: Array<{ from: MFEState; to: MFEState; timestamp: Date }> = [];

  /**
   * Tracks currently executing lifecycle phases to prevent re-entrancy
   */
  private _lifecycleStack: Array<{capability: string, phase: string}> = [];

  /**
   * Named queries (ADR-132 §2): the last inputs, jwt and user each declared
   * query ran with, so a delivered state key can re-run it.
   */
  private readonly namedQueries = new Map<
    string,
    { inputs: Record<string, unknown>; jwt?: string; user?: UserContext }
  >();
  /** Listeners for each named query's results (ADR-132 §2). */
  private readonly queryListeners = new Map<string, Set<QueryResultListener>>();
  /** Refetch coalescing (ADR-132 §5): at most one run in flight per query, plus one pending. */
  private readonly refetchInFlight = new Set<string>();
  private readonly refetchPending = new Set<string>();
  /** Unsubscribes from the current channel's state keys; replaced on re-attach. */
  private stopStateKeys?: () => void;

  constructor(manifest: DSLManifest, deps: BaseMFEDependencies = {}) {
    this.manifest = manifest;
    this.deps = deps;
  }

  /**
   * Attach a daemon control-plane socket after construction (ADR-057).
   *
   * Generated MFEs are built without deps; when a host composes one
   * (LayoutManager, ADR-055) it injects a per-slot virtual channel here so the
   * platform capability `updateControlPlaneState` rides the host's single
   * physical socket. `deps` is readonly, but `wsClient` is a mutable member of
   * it. Idempotent: re-attaching replaces the channel.
   */
  public attachControlPlane(wsClient: DaemonWebSocketClient): void {
    this.deps.wsClient = wsClient;
    // Listen for state keys on the newest channel only (ADR-132 §3): a
    // re-attached MFE must not keep hearing its previous slot.
    this.stopStateKeys?.();
    this.stopStateKeys = wsClient.onStateKey?.((stateKey) => this.onStateKeyDelivered(stateKey));
  }

  /**
   * Whether a host has composed this MFE: the LayoutManager attaches its
   * control plane to every MFE it mounts (ADR-057), and nothing else does. A
   * ported monolith's data functions read through the BFF when this is true
   * and run the monolith's own code when it is not (ADR-128 §1).
   */
  public inControlPlane(): boolean {
    return this.deps.wsClient !== undefined;
  }

  // ===========================================================================
  // State Management (REQ-056)
  // ===========================================================================
  
  /**
   * Get current state
   */
  public getState(): MFEState {
    return this.state;
  }
  
  /**
   * Assert that current state matches expected state
   * @throws Error if state doesn't match
   */
  protected assertState(...expectedStates: MFEState[]): void {
    if (!expectedStates.includes(this.state)) {
      const error = new BusinessError(
        `Invalid state: expected ${expectedStates.join(' or ')}, got ${this.state}`,
        'INVALID_STATE'
      );
      if (this.deps?.errorHandler) {
        this.deps.errorHandler.handle(error, {} as Context);
      }
      throw error;
    }
  }
  
  /**
   * Transition to a new state
   * @throws Error if transition is invalid
   */
  protected transitionState(newState: MFEState): void {
    const validTransitions = VALID_TRANSITIONS[this.state];
    const isValid = this.deps?.stateValidator
      ? this.deps.stateValidator.isValidTransition(this.state, newState)
      : isValidLifecycleTransition(this.state, newState);

    if (!isValid) {
      const error = new BusinessError(
        `Invalid state transition: ${this.state} → ${newState}. ` +
          `Valid transitions: ${validTransitions.join(', ')}`,
        'INVALID_STATE_TRANSITION'
      );
      if (this.deps?.errorHandler) {
        this.deps.errorHandler.handle(error, {} as Context);
      }
      throw error;
    }

    const oldState = this.state;
    this.state = newState;

    this.stateHistory.push({
      from: oldState,
      to: newState,
      timestamp: new Date()
    });
  }
  
  // ===========================================================================
  // Lifecycle Orchestration (REQ-042, REQ-057)
  // ===========================================================================
  
  /**
   * Execute lifecycle hooks for a capability phase
   * 
   * @param capability - Capability name (load, render, etc.)
   * @param phase - Lifecycle phase (before, main, after, error)
   * @param context - Execution context
   */
  protected async executeLifecycle(
    capability: string,
    phase: 'before' | 'main' | 'after' | 'error',
    context: Context
  ): Promise<void> {
    // WHY (ADR-001): a manifest may map a lifecycle hook to a wrapper method
    // that itself invokes the capability the hook is attached to. That is a
    // cycle the manifest author cannot see, and it does not fail politely — it
    // recurses until the process dies of OOM. The guard is a last-resort net at
    // the platform level, deliberately placed where every phase passes through:
    // no manifest can opt out of it, because no manifest reaches the hook loop
    // without going through here first.
    //
    // It SKIPS rather than throws. The re-entrant call is the bug, but the
    // outer call is usually legitimate work a user is waiting on, and killing
    // that too would turn one authoring mistake into a broken capability.
    if (this._lifecycleStack.some(e => e.capability === capability && e.phase === phase)) {
      console.error(`Re-entrant lifecycle detected for capability="${capability}" phase="${phase}"; skipping`);
      return;
    }
    this._lifecycleStack.push({capability, phase});
    // DI: allow manifest parsing override
    const capabilityConfig = this.deps?.manifestParser
      ? this.deps.manifestParser.parse(this.manifest)[capability]
      : this.findCapabilityConfig(capability);
    if (!capabilityConfig?.lifecycle) {
      this._lifecycleStack.pop();
      return; // No lifecycle hooks defined
    }

    const hooks = capabilityConfig.lifecycle[phase];
    if (!hooks || hooks.length === 0) {
      this._lifecycleStack.pop();
      return; // No hooks for this phase
    }

    // Update context with phase and capability
    context.phase = phase;
    context.capability = capability;

    // Hooks run sequentially through executeHookEntry -> executeHook, which is
    // where ADR-002 lives: handler arrays (REQ-045), `contained` containment
    // and `mandatory` (REQ-042), main-phase propagation, and telemetry on every
    // failure. Substituting execution happens BELOW this, at
    // `deps.customHandlers` in invokeHandler, so a substitute cannot sidestep
    // any of it (ADR-079).
    for (const hookEntry of hooks) {
      await this.executeHookEntry(hookEntry, context, phase);
    }
    this._lifecycleStack.pop();
  }
  
  /**
   * Execute a single hook entry (name → config)
   */
  private async executeHookEntry(
    hookEntry: LifecycleHookEntry,
    context: Context,
    phase: string
  ): Promise<void> {
    for (const [hookName, hookConfig] of Object.entries(hookEntry)) {
      await this.executeHook(hookName, hookConfig, context, phase);
    }
  }
  
  /**
   * Execute a single hook with error handling
   * 
   * REQ-042: Non-mandatory/mandatory hooks fail silently (logged + telemetry)
   * REQ-042: Main phase failures propagate
   * REQ-043: All hook failures emit telemetry
   * REQ-045: Handler arrays execute sequentially, continue on failure for non-main phases
   */
  private async executeHook(
    hookName: string,
    hookConfig: LifecycleHook,
    context: Context,
    phase: string
  ): Promise<void> {
    // Handle array of handlers (REQ-045)
    const handlers = Array.isArray(hookConfig.handler)
      ? hookConfig.handler
      : [hookConfig.handler];

    for (const handlerName of handlers) {
      try {
        // Contained flag: wrap in try-catch (REQ-042)
        if (hookConfig.contained) {
          try {
            await this.invokeGuarded(hookName, handlerName, hookConfig, context);
          } catch (error) {
            // Contained errors are logged but don't propagate
            await this.emitHookFailure(hookName, handlerName, error as Error, context, 'warn');
          }
        } else {
          // Non-contained: errors may propagate
          await this.invokeGuarded(hookName, handlerName, hookConfig, context);
        }
      } catch (error) {
        // Handler failed
        await this.emitHookFailure(hookName, handlerName, error as Error, context, phase === 'main' ? 'error' : 'warn');
        
        // REQ-042: Main phase failures propagate immediately
        if (phase === 'main') {
          throw error;
        }
        
        // REQ-045: Before/after/error phase failures continue to next handler in array
        // (already logged via telemetry, continue loop)
      }
    }
  }
  
  /**
   * Invoke one handler under the hook's declared timeout and retry policy.
   *
   * Retry wraps timeout, so every attempt gets a fresh timer and a timeout is
   * itself a classifiable, retryable failure (ADR-029 "Retry Integration").
   * Both are opt-in per hook: with neither `timeout` nor `errorHandling`
   * declared this is exactly `invokeHandler` — no timer, one attempt. It runs
   * inside executeHook's containment, so `contained`, main-phase propagation
   * and failure telemetry apply to what finally comes out of it (ADR-002).
   */
  private async invokeGuarded(
    hookName: string,
    handlerName: string,
    hookConfig: LifecycleHook,
    context: Context
  ): Promise<void> {
    const timeoutMs = hookConfig.timeout;
    const attempt = timeoutMs === undefined
      ? (): Promise<void> => this.invokeHandler(handlerName, context)
      : (): Promise<void> => withTimeout(
          async (signal) => {
            const previous = context.signal;
            context.signal = signal;
            try {
              await this.invokeHandler(handlerName, context);
            } finally {
              context.signal = previous;
            }
          },
          { timeoutMs, onTimeout: hookConfig.onTimeout ?? 'error', hookName },
          context
        );

    if (!hookConfig.errorHandling) {
      await attempt();
      return;
    }
    await withRetry(
      attempt,
      NO_RETRY,
      hookConfig.errorHandling,
      context,
      hookName,
      (name) => (ctx) => this.invokeHandler(name, ctx)
    );
  }

  /**
   * Invoke a handler by name (platform.* or custom.*)
   * 
   * REQ-058: Platform handlers resolved from standard library
   * REQ-057: Custom handlers resolved from developer class
   *
   * WHY (ADR-079): this is THE seam. `deps.customHandlers` is consulted here,
   * inside the hook loop, which means a substituted handler still runs under
   * every guarantee ADR-002 makes — containment, main-phase propagation,
   * telemetry on failure. BaseMFE once had a second seam,
   * `deps.lifecycleExecutor`, wrapped around the whole phase loop; anything
   * injected there skipped all of it silently. It was deleted rather than
   * documented. Substituting execution means providing a handler, not
   * replacing the engine — so a new injection point that can bypass
   * `executeHook` does not belong in this class.
   */
  protected async invokeHandler(handlerName: string, context: Context): Promise<void> {
    if (handlerName.startsWith('platform.')) {
      // Platform: DI map first, then the static library.
      const platformHandlerName = handlerName.slice(9);
      const injected = this.deps?.platformHandlers?.[platformHandlerName];
      if (injected) {
        await injected(context);
      } else {
        await this.invokePlatformHandler(platformHandlerName, context);
      }
      return;
    }

    // Custom: DI map by full name, then by last segment (e.g. 'custom.fail'
    // -> 'fail'), finally a method on the subclass.
    const injected = this.deps?.customHandlers?.[handlerName];
    if (injected) {
      await injected(context);
      return;
    }
    const lastSegment = handlerName.includes('.') ? handlerName.split('.').pop()! : handlerName;
    const injectedLastSegment = this.deps?.customHandlers?.[lastSegment];
    if (injectedLastSegment) {
      await injectedLastSegment(context);
      return;
    }
    await this.invokeCustomHandler(lastSegment, context);
  }

  /**
   * Invoke a platform handler from the standard library — a flat, statically
   * built map (PLATFORM_HANDLER_LIBRARY), so resolution is a single lookup.
   *
   * WHY (ADR-076, superseding ADR-025): platform handlers are plain exported
   * async functions of shape (context) => Promise<unknown>, resolved by their
   * literal export name. The earlier design gave each one a class implementing
   * a PlatformHandler interface, registered into a PlatformHandlerRegistry —
   * ceremony that bought nothing, because ADR-002's before/main/after/error
   * model already decides when a handler runs. Adding a handler is now
   * exporting a function from ./handlers; nothing registers it anywhere.
   *
   * @throws Error if platform handler not found
   */
  protected async invokePlatformHandler(name: string, context: Context): Promise<void> {
    const handlerFn = PLATFORM_HANDLER_LIBRARY.get(name);
    if (!handlerFn) {
      throw new BusinessError(
        `Platform handler not implemented: platform.${name}. Expected method do${name.charAt(0).toUpperCase() + name.slice(1)} on MFE class.`,
        'PLATFORM_HANDLER_NOT_FOUND'
      );
    }
    await handlerFn(context);
  }

  /**
   * Invoke a custom handler from developer implementation
   * @throws Error if custom handler not found
   */
  protected async invokeCustomHandler(name: string, context: Context): Promise<void> {
    const method = (this as unknown as Record<string, unknown>)[name];
    if (typeof method !== 'function') {
      throw new BusinessError(
        `Custom handler not found: ${name}. ` +
        `Either implement a method on your MFE class — ` +
        `\`private async ${name}(context: Context): Promise<void> { ... }\` — ` +
        `or declare a source module in the DSL manifest (ADR-040), e.g. ` +
        `\`${name}: { handler: ${name}, source: './handlers/${name}' }\`.`,
        'CUSTOM_HANDLER_NOT_FOUND'
      );
    }
    await (method as (context: Context) => Promise<void>).call(this, context);
  }
  
  /**
   * Emit telemetry for hook failure (REQ-043)
   */
  private async emitHookFailure(
    hookName: string,
    handlerName: string,
    error: Error,
    context: Context,
    severity: 'error' | 'warn'
  ): Promise<void> {
    const event: TelemetryEvent = {
      name: 'lifecycle-error',
      capability: 'lifecycle',
      phase: context.phase || 'unknown',
      status: 'error',
      metadata: {
        source: 'lifecycle-hook',
        hook: hookName,
        handler: handlerName,
        capability: context.capability,
        mfe: this.manifest.name,
        severity,
        tags: ['lifecycle', 'hook-failure'],
        error: {
          message: error.message,
          stack: error.stack
        }
      },
      timestamp: new Date()
    };

    if (this.deps?.telemetry) {
      this.deps.telemetry.emit(event);
    } else {
      // Default: log to console
      console.error('[Telemetry]', JSON.stringify(event, null, 2));
    }
  }
  
  /**
   * Find capability configuration from manifest
   */
  private findCapabilityConfig(capability: string): CapabilityLifecycleConfig | null {
    if (!this.manifest.capabilities) {
      return null;
    }

    const lc = capability.toLowerCase();
    for (const entry of this.manifest.capabilities) {
      const key = Object.keys(entry).find(k => k.toLowerCase() === lc);
      if (key) {
        return entry[key] as unknown as CapabilityLifecycleConfig;
      }
    }

    return null;
  }
  
  // ===========================================================================
  // Platform Capabilities (REQ-054)
  // Generated wrappers that orchestrate lifecycle
  // ===========================================================================

  /**
   * Orchestrate one capability invocation as an explicit middleware pipeline.
   *
   * The pipeline is a data structure — each stage is a small composable
   * middleware, so the execution model can be read (and, later, extended: the
   * proposed ADR-028/031/032 stages would) — adr-lint-ignore: code-cites-ratified-adr
   * instead of being buried in procedural code. Timeout and retry (ADR-029/030)
   * are not stages here: they are per-hook policy, applied around each handler
   * call in invokeGuarded():
   *
   *   stateGuard → stateTransition(enter) → errorBoundary(
   *     lifecycle(before) → lifecycle(main) → doX → lifecycle(after) →
   *     stateTransition(exit)
   *   )
   *
   * The error boundary sits AFTER the guard and enter-transition on purpose:
   * an invalid-state or invalid-transition error propagates without running
   * the capability's error lifecycle phase or error state, exactly as before.
   * Per-capability variation (allowed pre-states, enter/exit/error states)
   * lives in CAPABILITY_DESCRIPTORS.
   */
  private async executeCapability<T>(
    name: string,
    doFn: (context: Context) => Promise<T>,
    context: Context
  ): Promise<T> {
    const desc = CAPABILITY_DESCRIPTORS[name];
    const result: { value?: T; failure?: Error } = {};

    const pipeline: Middleware[] = [
      this.stateGuard(desc.preStates),
      this.stateTransition(desc.enterState),
      this.errorBoundary(name, desc.errorState),
      this.lifecyclePhase(name, 'before'),
      this.lifecyclePhase(name, 'main'),
      async (ctx, next) => {
        this.assertCapabilityImplemented(name);
        result.value = await doFn(ctx);
        // A failure answered in the result (`{ status: 'error' }`, the envelope a caller
        // reads) is still a failure: its error hooks run and its after hooks do not, as
        // for a throw (ADR-042, REQ-042). The lifecycle state is left as it was.
        result.failure = reportedFailure(result.value);
        if (result.failure) {
          this.reportedFailures.add(ctx);
          await this.executeLifecycle(name, 'error', { ...ctx, error: result.failure });
        }
        await next();
      },
      this.lifecyclePhase(name, 'after'),
      this.stateTransition(desc.exitState),
    ];

    await runPipeline(pipeline, context);
    return result.value as T;
  }

  /**
   * Guard the doX() invocation: the abstract-method contract is compile-time
   * only, so a subclass built without the method (plain JS, `as any` casts,
   * partial test doubles) would otherwise fail with a raw TypeError. Throw
   * the descriptive platform error instead — same message the handler
   * resolution path uses. Runs inside the error boundary, after the
   * before/main phases, so the error lifecycle semantics match a failing
   * implementation.
   */
  private assertCapabilityImplemented(name: string): void {
    const methodName = `do${name.charAt(0).toUpperCase()}${name.slice(1)}`;
    const method = (this as unknown as Record<string, unknown>)[methodName];
    if (typeof method !== 'function') {
      throw new BusinessError(
        `Platform handler not implemented: platform.${name}. Expected method ${methodName} on MFE class.`,
        'CAPABILITY_NOT_IMPLEMENTED'
      );
    }
  }

  /** Middleware: assert the MFE is in one of the allowed pre-states. */
  private stateGuard(preStates: readonly MFEState[]): Middleware {
    return async (_ctx, next) => {
      if (preStates.length > 0) {
        this.assertState(...preStates);
      }
      await next();
    };
  }

  /** Middleware: transition the state machine (no-op when state is undefined). */
  private stateTransition(state: MFEState | undefined): Middleware {
    return async (_ctx, next) => {
      if (state) {
        this.transitionState(state);
      }
      await next();
    };
  }

  /** Middleware: run one lifecycle phase's DSL hooks for a capability. */
  private lifecyclePhase(capability: string, phase: 'before' | 'main' | 'after'): Middleware {
    return async (ctx, next) => {
      // No after phase for a capability whose result reported a failure (ADR-042).
      if (!(phase === 'after' && this.reportedFailures.has(ctx))) await this.executeLifecycle(capability, phase, ctx);
      await next();
    };
  }

  /** Invocations whose result reported a failure: their after phase does not run. */
  private readonly reportedFailures = new WeakSet<Context>();

  /**
   * Middleware: on downstream failure, run the capability's error lifecycle
   * phase and error-state transition, then rethrow.
   */
  private errorBoundary(capability: string, errorState: MFEState | undefined): Middleware {
    return async (ctx, next) => {
      try {
        await next();
      } catch (error) {
        await this.executeLifecycle(capability, 'error', { ...ctx, error: error as Error });
        if (errorState) {
          this.transitionState(errorState);
        }
        throw error;
      }
    };
  }

  /**
   * Load capability: Initialize and prepare MFE for use
   */
  public async load(context: Context): Promise<LoadResult> {
    return this.executeCapability('load', (ctx) => this.doLoad(ctx), context);
  }

  /**
   * Render capability: Render MFE UI into target container
   */
  public async render(context: Context): Promise<RenderResult> {
    return this.executeCapability('render', (ctx) => this.doRender(ctx), context);
  }

  /**
   * Refresh capability: Refresh MFE data/state
   */
  public async refresh(context: Context): Promise<void> {
    return this.executeCapability('refresh', (ctx) => this.doRefresh(ctx), context);
  }

  /**
   * AuthorizeAccess capability: Check authorization
   */
  public async authorizeAccess(context: Context): Promise<boolean> {
    return this.executeCapability('authorizeAccess', (ctx) => this.doAuthorizeAccess(ctx), context);
  }

  /**
   * Health capability: Check MFE health status
   */
  public async health(context: Context): Promise<HealthResult> {
    return this.executeCapability('health', (ctx) => this.doHealth(ctx), context);
  }

  /**
   * Describe capability: Return MFE metadata
   */
  public async describe(context: Context): Promise<DescribeResult> {
    return this.executeCapability('describe', (ctx) => this.doDescribe(ctx), context);
  }

  /**
   * Schema capability: Return GraphQL/JSON schema
   */
  public async schema(context: Context): Promise<SchemaResult> {
    return this.executeCapability('schema', (ctx) => this.doSchema(ctx), context);
  }

  /**
   * Query capability: Execute data query
   */
  public async query(context: Context): Promise<QueryResult> {
    const name = this.declaredQueryName(context.inputs?.name);
    if (name === undefined) {
      return this.executeCapability('query', (ctx) => this.doQuery(ctx), context);
    }
    // Remembered before it runs, so a query whose first fetch fails is still
    // re-run when its data changes (ADR-132 §2).
    this.namedQueries.set(name, { inputs: { ...(context.inputs ?? {}) }, jwt: context.jwt, user: context.user });
    const result = await this.executeCapability('query', (ctx) => this.doQuery(ctx), context);
    this.notifyQueryListeners(name, result);
    return result;
  }

  /**
   * Listen for every result of a named query — the first fetch and each
   * refetch (ADR-132 §2). The name must be declared in `data.queries`.
   * Returns an unsubscribe function.
   */
  public onQueryResult(name: string, listener: QueryResultListener): () => void {
    const declared = this.declaredQueryName(name) as string;
    let listeners = this.queryListeners.get(declared);
    if (!listeners) {
      listeners = new Set();
      this.queryListeners.set(declared, listeners);
    }
    listeners.add(listener);
    return () => {
      listeners?.delete(listener);
    };
  }

  /**
   * The declared query a `name` input refers to, or undefined when there is
   * no name. An undeclared name is a typed ValidationError (ADR-132 §2).
   */
  private declaredQueryName(name: unknown): string | undefined {
    if (name === undefined) return undefined;
    if (typeof name !== 'string' || !this.declaredQueries().some((q) => q.name === name)) {
      throw new RuntimeValidationError(
        `query "${String(name)}" is not declared in data.queries of ${this.manifest.name}`,
        'context.inputs.name',
        'declared'
      );
    }
    return name;
  }

  private declaredQueries(): ReadonlyArray<{ name: string; refetchOn: readonly string[] }> {
    return this.manifest.data?.queries ?? [];
  }

  private notifyQueryListeners(name: string, result: QueryResult): void {
    for (const listener of Array.from(this.queryListeners.get(name) ?? [])) {
      try {
        listener(result);
      } catch {
        /* a listener's failure is its own; the others still hear the result */
      }
    }
  }

  /**
   * A state key arrived down this MFE's channel (ADR-132 §5): re-run every
   * named query that has run before and lists a matching key in `refetchOn`.
   */
  private onStateKeyDelivered(stateKey: string): void {
    for (const query of this.declaredQueries()) {
      if (!this.namedQueries.has(query.name)) continue;
      if (query.refetchOn.some((pattern) => stateKeyMatches(pattern, stateKey))) {
        this.scheduleRefetch(query.name, stateKey);
      }
    }
  }

  /** At most one refetch in flight per query; a key arriving mid-fetch queues exactly one more. */
  private scheduleRefetch(name: string, stateKey: string): void {
    if (this.refetchInFlight.has(name)) {
      this.refetchPending.add(name);
      return;
    }
    void this.runRefetch(name, stateKey);
  }

  private async runRefetch(name: string, stateKey: string): Promise<void> {
    const last = this.namedQueries.get(name);
    if (!last) return;
    this.refetchInFlight.add(name);
    this.deps.telemetry?.emit({
      name: 'query-refetch',
      capability: 'query',
      phase: 'refetch',
      status: 'start',
      metadata: { mfe: this.manifest.name, query: name, stateKey },
      timestamp: new Date(),
    });
    try {
      await this.query(
        ContextFactory.create({ capability: 'query', inputs: last.inputs, jwt: last.jwt, user: last.user })
      );
    } catch {
      // The query's own error path has run (executeCapability); the last good
      // result stays with its listeners, and the next key tries again.
    } finally {
      this.refetchInFlight.delete(name);
      if (this.refetchPending.delete(name)) void this.runRefetch(name, stateKey);
    }
  }

  /**
   * Emit capability: Emit telemetry/events
   */
  public async emit(context: Context): Promise<EmitResult> {
    return this.executeCapability('emit', (ctx) => this.doEmit(ctx), context);
  }

  /**
   * UpdateControlPlaneState capability: Push domain state to the daemon so the
   * Registry can re-evaluate what should be shown.
   *
   * This is distinct from emit() (telemetry/observers). Use this when internal
   * MFE state has changed in a way that should drive registry resolution:
   *
   *   - Analysis complete → registry may transition to a DataVisualization MFE
   *   - Form submitted    → registry may resolve a Confirmation MFE
   *   - Wizard step done  → registry may resolve the next step's MFE
   *   - Error escalation  → registry may route to an EscalationHandler MFE
   *
   * context.inputs must carry:
   *   stateKey: string             — semantic name ("analysis.complete", "form.submitted")
   *   stateData: Record<…>         — domain context the registry rules engine evaluates
   *   correlationId?: string       — links this update to the originating render/action
   *
   * The daemon routes this through sendAction → Registry handleMessage.
   * The registry re-evaluates rules and may resolve a new MFE + capability.
   * Available from 'ready' or 'rendering' — an MFE can push state mid-render.
   */
  public async updateControlPlaneState(context: Context): Promise<ControlPlaneStateResult> {
    return this.executeCapability(
      'updateControlPlaneState',
      (ctx) => this.doUpdateControlPlaneState(ctx),
      context
    );
  }
  
  // ===========================================================================
  // Abstract Methods (REQ-054, REQ-057)
  // Developer MUST implement these in concrete MFE class
  // ===========================================================================
  
  /**
   * Implement load logic for this MFE
   * Type-specific: Module Federation for 'remote', GraphQL Mesh for 'bff', etc.
   */
  protected abstract doLoad(context: Context): Promise<LoadResult>;
  
  /**
   * Implement render logic for this MFE
   */
  protected abstract doRender(context: Context): Promise<RenderResult>;
  
  /**
   * Implement refresh logic for this MFE
   */
  protected abstract doRefresh(context: Context): Promise<void>;
  
  /**
   * Implement authorization logic for this MFE
   */
  protected abstract doAuthorizeAccess(context: Context): Promise<boolean>;
  
  /**
   * Implement health check logic for this MFE
   */
  protected abstract doHealth(context: Context): Promise<HealthResult>;
  
  /**
   * Implement describe logic for this MFE
   */
  protected abstract doDescribe(context: Context): Promise<DescribeResult>;
  
  /**
   * Implement schema retrieval logic for this MFE
   */
  protected abstract doSchema(context: Context): Promise<SchemaResult>;
  
  /**
   * Execute a GraphQL query against this MFE's BFF endpoint.
   *
   * Default implementation dispatches `context.inputs.document` + `context.inputs.variables`
   * to the BFF URL resolved in priority order: context.inputs.bffUrl →
   * deps.bffUrl → BFF_URL env var → manifest.endpoint + manifest.data.serve.endpoint →
   * manifest.data.serve.endpoint → '/graphql'. See the numbered comment in the body
   * for the authoritative order.
   *
   * An MFE with no `data:` section (and no explicit bffUrl override) has no BFF —
   * it returns `{ data: null }` rather than dialing a non-existent endpoint, so
   * the query capability is uniform across every MFE and both frameworks (ADR-070).
   *
   * Override in concrete subclasses for typed, operation-specific queries:
   *
   *   protected async doQuery(context: Context): Promise<QueryResult> {
   *     const { document, variables } = context.inputs as QueryInput;
   *     const data = await bffQuery(document, variables, {
   *       ...(context.jwt ? { Authorization: `Bearer ${context.jwt}` } : {}),
   *     });
   *     return { data };
   *   }
   */
  protected async doQuery(context: Context): Promise<QueryResult> {
    const inputs = (context.inputs ?? {}) as Partial<QueryInput> & { bffUrl?: string };
    const m = this.manifest as { endpoint?: string; data?: { serve?: { endpoint?: string } } };

    // Explicit BFF overrides (priority 1-3) win over any manifest/env default.
    const override =
      inputs.bffUrl ??
      this.deps.bffUrl ??
      (typeof process !== 'undefined' ? process.env['BFF_URL'] : undefined);

    // Uniform no-data contract (ADR-070): an MFE with no `data:` section has no
    // BFF to answer and contributes no subgraph to the experience supergraph, so
    // its query() resolves to null rather than dialing a non-existent '/graphql'.
    // This makes the query capability uniform across every MFE and both
    // frameworks — Angular remotes inherit this instead of throwing.
    if (!override && !m.data) {
      return { data: null };
    }

    if (!inputs.document) {
      throw new RuntimeValidationError(
        'context.inputs.document is required for the query capability',
        'context.inputs.document',
        'required',
      );
    }

    // URL resolution order (ADR-053):
    //   1-3. override — context.inputs.bffUrl → deps.bffUrl → BFF_URL env (above)
    //   4. manifest.endpoint + manifest.data.serve.endpoint — self-describing manifest
    //   5. manifest.data.serve.endpoint alone (relative path)
    //   6. '/graphql' fallback (only when a data: section is present)
    const servePath = m.data?.serve?.endpoint ?? '/graphql';
    const derivedUrl = m.endpoint ? `${m.endpoint}${servePath}` : servePath;
    const bffUrl = override ?? derivedUrl;

    const authHeaders: Record<string, string> = context.jwt
      ? { Authorization: `Bearer ${context.jwt}` }
      : {};

    // A transport failure is answered in the envelope, never thrown (ADR-053
    // §3, ADR-096), and typed from one table so a caller can decide whether to
    // retry (ADR-106). A fetch that gets no response at all used to escape
    // here as a raw TypeError; it is the same kind of failure, answered the
    // same way.
    let response: Response;
    try {
      response = await fetch(bffUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          // The BFF's mesh-context takes this as the request's correlation id
          // and mints a random one without it. The Angular template's own
          // doQuery sent it; lifted here when that override was removed so both
          // lanes send it (ADR-106 §3). An explicit context header still wins.
          ...(context.requestId ? { 'X-Request-ID': context.requestId } : {}),
          // A declared query (data.queries) is live data that ADR-132 refetches;
          // the generated BFF does not cache a request carrying this (ADR-133).
          // query() has already rejected an undeclared name.
          ...(typeof inputs.name === 'string' ? { 'X-SMT-Query': inputs.name } : {}),
          ...(context.headers ?? {}),
          ...authHeaders,
        },
        body: JSON.stringify({ query: inputs.document, variables: inputs.variables }),
      });
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error);
      return {
        data: null,
        errors: [{ message: `BFF request failed: ${reason}`, ...classifyHttpOutcome(0), status: 0 }],
      };
    }

    if (!response.ok) {
      return {
        data: null,
        errors: [
          {
            message: `BFF request failed: ${response.status} ${response.statusText}`,
            ...classifyHttpOutcome(response.status),
            status: response.status,
          },
        ],
      };
    }

    const json = (await response.json()) as { data?: unknown; errors?: Array<{ message: string; path?: string[] }> };
    return { data: json.data ?? null, errors: json.errors };
  }
  
  /**
   * Implement telemetry emission logic for this MFE
   */
  protected abstract doEmit(context: Context): Promise<EmitResult>;

  /**
   * Push meaningful domain state to the daemon/registry control plane.
   *
   * Called when this MFE has produced state that should influence registry
   * resolution — not telemetry, but semantic state the rules engine acts on.
   *
   * context.inputs:
   *   stateKey: string            — e.g. "analysis.complete", "form.submitted"
   *   stateData: Record<…>        — domain data the registry rules engine reads
   *   correlationId?: string      — link to the originating render/action
   *
   * Implementations send this via the daemon's sendAction → handleMessage path.
   * A WebSocket MFE sends a GraphQL mutation; a server-side MFE calls the
   * daemon's REST or WS endpoint directly.
   */
  protected abstract doUpdateControlPlaneState(context: Context): Promise<ControlPlaneStateResult>;
}
