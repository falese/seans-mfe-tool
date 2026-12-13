/**
 * @jest-environment jsdom
 *
 * useMfeQuery (ADR-132 §6, React lane): runs a named query on mount and
 * re-renders with every later result — including refetches triggered by a
 * control-plane state key. Refs #484.
 */
import * as React from 'react';
import { render, act, cleanup } from '@testing-library/react';
import { useMfeQuery, type MfeQueryRunner } from '../use-mfe-query';

afterEach(() => cleanup());

type Listener = (r: { data: unknown; errors?: unknown[] }) => void;

function fakeMfe() {
  const listeners = new Map<string, Set<Listener>>();
  const calls: Array<{ name?: unknown; document?: unknown; variables?: unknown }> = [];
  let next: () => Promise<{ data: unknown }> = async () => ({ data: { n: calls.length } });
  const mfe: MfeQueryRunner & {
    calls: typeof calls;
    push(name: string, r: { data: unknown }): void;
    listenerCount(name: string): number;
    respondWith(fn: () => Promise<{ data: unknown }>): void;
  } = {
    calls,
    async query(context) {
      const inputs = context.inputs as { name?: string };
      calls.push(inputs);
      const result = await next();
      if (inputs.name) for (const l of listeners.get(inputs.name) ?? []) l(result);
      return result;
    },
    onQueryResult(name, listener) {
      if (!listeners.has(name)) listeners.set(name, new Set());
      listeners.get(name)!.add(listener);
      return () => listeners.get(name)!.delete(listener);
    },
    push(name, r) {
      for (const l of listeners.get(name) ?? []) l(r);
    },
    listenerCount(name) {
      return listeners.get(name)?.size ?? 0;
    },
    respondWith(fn) {
      next = fn;
    },
  };
  return mfe;
}

function Probe(props: { mfe: MfeQueryRunner; variables?: Record<string, unknown> }) {
  const { data, loading, error } = useMfeQuery<{ n: number }>(props.mfe, 'shieldStatus', '{ shields }', props.variables);
  return (
    <div data-testid="out">
      {loading ? 'loading' : error ? `error:${error.message}` : `n=${data?.n ?? 'none'}`}
    </div>
  );
}

describe('useMfeQuery', () => {
  it('runs the named query on mount and renders its data', async () => {
    const mfe = fakeMfe();
    let view!: ReturnType<typeof render>;
    await act(async () => {
      view = render(<Probe mfe={mfe} variables={{ ship: 'h1' }} />);
    });
    expect(mfe.calls).toEqual([{ name: 'shieldStatus', document: '{ shields }', variables: { ship: 'h1' } }]);
    expect(view.getByTestId('out').textContent).toBe('n=1');
  });

  it('re-renders with a result delivered later — a refetch', async () => {
    const mfe = fakeMfe();
    let view!: ReturnType<typeof render>;
    await act(async () => {
      view = render(<Probe mfe={mfe} />);
    });
    await act(async () => {
      mfe.push('shieldStatus', { data: { n: 99 } });
    });
    expect(view.getByTestId('out').textContent).toBe('n=99');
  });

  it('shows loading until the first result arrives', async () => {
    const mfe = fakeMfe();
    let release!: () => void;
    mfe.respondWith(() => new Promise((r) => (release = () => r({ data: { n: 7 } }))));
    let view!: ReturnType<typeof render>;
    await act(async () => {
      view = render(<Probe mfe={mfe} />);
    });
    expect(view.getByTestId('out').textContent).toBe('loading');
    await act(async () => release());
    expect(view.getByTestId('out').textContent).toBe('n=7');
  });

  it('reports a failed first fetch as an error', async () => {
    const mfe = fakeMfe();
    mfe.respondWith(async () => {
      throw new Error('bff down');
    });
    let view!: ReturnType<typeof render>;
    await act(async () => {
      view = render(<Probe mfe={mfe} />);
    });
    expect(view.getByTestId('out').textContent).toBe('error:bff down');
  });

  it('does not re-run when re-rendered with equal variables', async () => {
    const mfe = fakeMfe();
    let view!: ReturnType<typeof render>;
    await act(async () => {
      view = render(<Probe mfe={mfe} variables={{ ship: 'h1' }} />);
    });
    await act(async () => {
      view.rerender(<Probe mfe={mfe} variables={{ ship: 'h1' }} />);
    });
    expect(mfe.calls).toHaveLength(1);
    await act(async () => {
      view.rerender(<Probe mfe={mfe} variables={{ ship: 'h2' }} />);
    });
    expect(mfe.calls).toHaveLength(2);
  });

  it('unsubscribes on unmount', async () => {
    const mfe = fakeMfe();
    let view!: ReturnType<typeof render>;
    await act(async () => {
      view = render(<Probe mfe={mfe} />);
    });
    expect(mfe.listenerCount('shieldStatus')).toBe(1);
    view.unmount();
    expect(mfe.listenerCount('shieldStatus')).toBe(0);
  });
});
