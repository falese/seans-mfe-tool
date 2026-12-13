/**
 * DaemonChannel — a virtual control-plane channel over the host's single
 * daemon socket (ADR-057).
 *
 * The host (LayoutManager, ADR-055) owns exactly one physical
 * graphql-transport-ws connection. Each layout slot — and, recursively, each
 * MFE composed within a slot — gets its own DaemonChannel, injected as the
 * MFE's `deps.wsClient` via `BaseMFE.attachControlPlane`. The channel
 * implements `DaemonWebSocketClient`, so the platform capability
 * `updateControlPlaneState` works unchanged, but every channel multiplexes onto
 * the one socket instead of opening its own.
 *
 * Outbound envelopes are stamped with the channel id (`metadata.channel`) so
 * the control plane — and the host — can reason about which slot/MFE a signal
 * came from. Nested hosts compose the id into a path (`main` → `main/quiz`).
 * Provided-slot addresses (`abc-kids-home/main`, ADR-068) share this "/"
 * namespace deliberately: in both cases the segment left of the "/" names the
 * container the signal originated under — a parent channel or a provider MFE —
 * so channel ids read uniformly as containment paths. Consumers must treat
 * the id as an opaque address, not split it to recover a slot name.
 *
 * Framework-neutral and DOM-free: it depends only on the neutral transport
 * `send()` and the `DaemonWebSocketClient` port (ADR-056 boundary).
 */
import type { DaemonWebSocketClient, StateKeyListener } from './graphql-ws-client';

/** The neutral slice of the host transport a channel rides — just `send`. */
export interface ChannelTransport {
  send(envelope: Record<string, unknown>): Promise<void>;
}

export class DaemonChannel implements DaemonWebSocketClient {
  /** Listeners for state keys delivered down this channel (ADR-132 §3). */
  private readonly listeners = new Set<StateKeyListener>();
  /** Nested channels; a delivered key cascades to them. */
  private readonly children = new Set<DaemonChannel>();

  constructor(
    private readonly transport: ChannelTransport,
    private readonly channelId: string,
    private readonly isConnected: () => boolean,
    private readonly parent?: DaemonChannel
  ) {}

  /** True when the host's single physical socket is open. */
  get connected(): boolean {
    return this.isConnected();
  }

  /** The channel's address (slot id, or nested path for recursive hosts). */
  get id(): string {
    return this.channelId;
  }

  /**
   * Open a nested channel for an MFE composed inside this one. The id composes
   * into a path so the control plane reasons about nested slots uniformly.
   */
  child(subId: string): DaemonChannel {
    const nested = new DaemonChannel(this.transport, `${this.channelId}/${subId}`, this.isConnected, this);
    this.children.add(nested);
    return nested;
  }

  /** Listen for state keys the host delivers down this channel (ADR-132 §3). */
  onStateKey(listener: StateKeyListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  /**
   * Retire this channel when its MFE is unmounted: drop its listeners and
   * nested channels, and detach it from its parent so keys stop reaching an
   * MFE that is no longer on screen.
   */
  close(): void {
    this.listeners.clear();
    for (const nested of Array.from(this.children)) nested.close();
    this.parent?.children.delete(this);
  }

  /**
   * Host-side: deliver a control-plane state key to this channel's listeners
   * and every nested channel's (ADR-132 §4). The channel does no matching —
   * each MFE decides whether the key concerns it. A throwing listener cannot
   * stop delivery to the others.
   */
  deliver(stateKey: string, stateData: Record<string, unknown>): void {
    for (const listener of Array.from(this.listeners)) {
      try {
        listener(stateKey, stateData);
      } catch {
        /* a listener's failure is its own; delivery continues */
      }
    }
    for (const nested of this.children) nested.deliver(stateKey, stateData);
  }

  /**
   * `updateControlPlaneState` sends `sendMessage($m)` with `m` = a JSON-encoded
   * action envelope. Decode it, stamp the channel id for per-slot attribution,
   * and route it over the host's single socket rather than opening a new one.
   * Returns true once the envelope is handed to the transport.
   */
  async mutation(
    _query: string,
    variables: Record<string, unknown>,
    _timeoutMs?: number
  ): Promise<boolean> {
    const raw = variables?.m;
    if (typeof raw !== 'string') return false;

    let envelope: Record<string, unknown>;
    try {
      envelope = JSON.parse(raw) as Record<string, unknown>;
    } catch {
      return false;
    }

    const metadata = (envelope.metadata as Record<string, unknown> | undefined) ?? {};
    envelope.metadata = { ...metadata, channel: this.channelId };
    await this.transport.send(envelope);
    return true;
  }
}
