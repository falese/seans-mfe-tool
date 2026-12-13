/**
 * useMfeQuery — the React lane's binding over named queries (ADR-132 §6).
 *
 * Runs a query declared in the manifest's `data.queries` through the MFE's
 * `query` capability when the component mounts (and again when the document
 * or variables change), then re-renders with every later result of that
 * name — which is how a refetch triggered by a control-plane state key
 * reaches the screen. The refetch itself is the runtime's (BaseMFE); this
 * hook only listens.
 *
 * Structural over the two members it needs, so it imports no MFE class.
 * Lives behind the `/react` entry, never the neutral barrel (ADR-056).
 */
import * as React from 'react';

/** The slice of BaseMFE this hook uses. */
export interface MfeQueryRunner {
  query(context: {
    requestId: string;
    timestamp: Date;
    capability?: string;
    inputs?: Record<string, unknown>;
  }): Promise<{ data: unknown; errors?: unknown[] }>;
  onQueryResult(name: string, listener: (result: { data: unknown; errors?: unknown[] }) => void): () => void;
}

export interface MfeQueryState<T> {
  /** The latest result's data; undefined until the first result. */
  data: T | undefined;
  /** GraphQL errors carried by the latest result, if any. */
  errors: unknown[] | undefined;
  /** True until the first result or failure. */
  loading: boolean;
  /** Set when the first fetch threw; a later result clears it. */
  error: Error | undefined;
}

function requestId(): string {
  return `req_${Date.now()}_${Math.random().toString(36).substring(2, 11)}`;
}

export function useMfeQuery<T = unknown>(
  mfe: MfeQueryRunner,
  name: string,
  document: string,
  variables?: Record<string, unknown>
): MfeQueryState<T> {
  const [state, setState] = React.useState<MfeQueryState<T>>({
    data: undefined,
    errors: undefined,
    loading: true,
    error: undefined,
  });
  // Variables compared by value, so a fresh object literal each render does not re-run the query.
  const variablesKey = JSON.stringify(variables ?? {});

  React.useEffect(() => {
    let live = true;
    const off = mfe.onQueryResult(name, (result) => {
      if (!live) return;
      setState({ data: result.data as T, errors: result.errors, loading: false, error: undefined });
    });
    mfe
      .query({
        requestId: requestId(),
        timestamp: new Date(),
        capability: 'query',
        inputs: { name, document, variables: JSON.parse(variablesKey) as Record<string, unknown> },
      })
      .catch((error: unknown) => {
        if (!live) return;
        setState((prev) => ({
          ...prev,
          loading: false,
          error: error instanceof Error ? error : new Error(String(error)),
        }));
      });
    return () => {
      live = false;
      off();
    };
  }, [mfe, name, document, variablesKey]);

  return state;
}
