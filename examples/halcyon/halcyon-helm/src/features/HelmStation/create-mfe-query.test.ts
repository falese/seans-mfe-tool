/**
 * createMfeQuery — waits out the render capability: a Solid component runs
 * during `render`, when the MFE refuses `query` with INVALID_STATE.
 */
import { createRoot } from 'solid-js';
import { createMfeQuery, type MfeQueryRunner } from './create-mfe-query';

function busy(): Error {
  return Object.assign(new Error('Invalid state: expected ready, got rendering'), { code: 'INVALID_STATE' });
}

describe('createMfeQuery', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it('retries while the MFE is still rendering, then delivers', async () => {
    let listener: ((r: { data: unknown }) => void) | undefined;
    const query = jest
      .fn()
      .mockRejectedValueOnce(busy())
      .mockRejectedValueOnce(busy())
      .mockImplementation(async () => {
        listener?.({ data: { ok: true } });
        return { data: { ok: true } };
      });
    const mfe: MfeQueryRunner = { query, onQueryResult: (_n, l) => ((listener = l), () => undefined) };

    const q = createRoot(() => createMfeQuery<{ ok: boolean }>(mfe, 'helm', '{ x }'));
    for (let i = 0; i < 3; i++) {
      await Promise.resolve();
      await jest.advanceTimersByTimeAsync(60);
    }
    expect(query).toHaveBeenCalledTimes(3);
    expect(q.data()).toEqual({ ok: true });
    expect(q.error()).toBeUndefined();
  });

  it('reports any other failure at once', async () => {
    const mfe: MfeQueryRunner = {
      query: jest.fn().mockRejectedValue(new Error('BFF down')),
      onQueryResult: () => () => undefined,
    };
    const q = createRoot(() => createMfeQuery(mfe, 'helm', '{ x }'));
    await jest.advanceTimersByTimeAsync(10);
    expect(q.error()).toBe('BFF down');
    expect(mfe.query).toHaveBeenCalledTimes(1);
  });
});
