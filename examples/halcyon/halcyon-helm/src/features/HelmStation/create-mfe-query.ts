/**
 * createMfeQuery — the Solid side of a named query (ADR-132).
 *
 * Runs the query once through the MFE's `query` capability and follows every
 * later result of that name — which is how a refetch triggered by a
 * control-plane state key reaches the screen. The React lane has this in the
 * runtime (`useMfeQuery`); the Solid lane's runtime helper is still to come
 * (#484), so the station carries this small one.
 */
import { createSignal, onCleanup, type Accessor } from 'solid-js';

const RETRY_MS = 50;
const RETRIES = 100;

export interface MfeQueryRunner {
  query(context: {
    requestId: string;
    timestamp: Date;
    capability?: string;
    inputs?: Record<string, unknown>;
  }): Promise<{ data: unknown; errors?: unknown[] }>;
  onQueryResult(name: string, listener: (result: { data: unknown; errors?: unknown[] }) => void): () => void;
}

export function createMfeQuery<T>(mfe: MfeQueryRunner, name: string, document: string): { data: Accessor<T | undefined>; error: Accessor<string | undefined> } {
  const [data, setData] = createSignal<T | undefined>(undefined);
  const [error, setError] = createSignal<string | undefined>(undefined);
  const off = mfe.onQueryResult(name, (result) => {
    setError(undefined);
    setData(() => result.data as T);
  });
  onCleanup(off);
  // A Solid component runs inside the MFE's `render` capability, when the
  // MFE refuses `query` with INVALID_STATE; React's effects run after it.
  // Ask again each frame until render has finished, for at most ~5 s.
  let attempts = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let disposed = false;
  onCleanup(() => {
    disposed = true;
    if (timer) clearTimeout(timer);
  });
  const run = (): void => {
    if (disposed) return;
    mfe
      .query({ requestId: `${name}-${Date.now()}`, timestamp: new Date(), capability: 'query', inputs: { name, document } })
      .catch((e: unknown) => {
        if ((e as { code?: unknown } | null)?.code === 'INVALID_STATE' && attempts++ < RETRIES) {
          timer = setTimeout(run, RETRY_MS);
          return;
        }
        setError(e instanceof Error ? e.message : String(e));
      });
  };
  run();
  return { data, error };
}
