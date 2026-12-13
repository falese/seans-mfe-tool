// @vitest-environment node
/**
 * OperatorFleet Feature Tests
 *
 * Rendered with Qwik's own test DOM (createDOM), which brings its own
 * document — hence the node environment above rather than jsdom.
 */
import { createDOM } from '@builder.io/qwik/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { REGISTRY_FIXTURE } from '../shared/fixtures';

const mockQuery = vi.hoisted(() => vi.fn());
vi.mock('../../platform/bff/bff', () => ({ query: mockQuery }));

import { OperatorFleet } from './OperatorFleet';

const settle = (): Promise<void> => new Promise((r) => setTimeout(r, 0));

describe('OperatorFleet', () => {
  beforeEach(() => {
    mockQuery.mockReset().mockResolvedValue(REGISTRY_FIXTURE);
  });

  it('heads the card with the registry totals', async () => {
    const { screen, render } = await createDOM();
    await render(<OperatorFleet />);
    await settle();
    expect(screen.querySelector('[data-total]')?.textContent).toBe('5 vessels · 2,370 t · 3 alongside');
  });

  it('lists each operator, largest capacity first, with how many are alongside', async () => {
    const { screen, render } = await createDOM();
    await render(<OperatorFleet />);
    await settle();
    const rows = [...screen.querySelectorAll('li[data-operator]')].map((li) => li.textContent);
    expect(rows).toEqual([
      'Vulcan Bulk Haulage2 · 1,730 t2 alongside',
      'Helios Cargo Lines2 · 580 t1 alongside',
      'Meridian Transit1 · 60 tnone alongside',
    ]);
  });

  it('shows the failure when the BFF is down', async () => {
    mockQuery.mockRejectedValue(new Error('BFF request failed: 0'));
    const { screen, render } = await createDOM();
    await render(<OperatorFleet />);
    await settle();
    expect(screen.textContent).toContain('Fleet unavailable');
  });
});
