// @vitest-environment node
/**
 * OperatorDirectory Feature Tests
 *
 * Rendered with Qwik's own test DOM (createDOM), which brings its own
 * document — hence the node environment above rather than jsdom.
 */
import { createDOM } from '@builder.io/qwik/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { REGISTRY_FIXTURE } from '../shared/fixtures';

const mockQuery = vi.hoisted(() => vi.fn());
vi.mock('../../platform/bff/bff', () => ({ query: mockQuery }));

import { OperatorDirectory } from './OperatorDirectory';

/** Resolve the resource and let Qwik flush what it renders. */
const settle = (): Promise<void> => new Promise((r) => setTimeout(r, 0));

describe('OperatorDirectory', () => {
  beforeEach(() => {
    mockQuery.mockReset().mockResolvedValue(REGISTRY_FIXTURE);
  });

  it('asks the BFF for vessels and dockings in one query', async () => {
    const { render } = await createDOM();
    await render(<OperatorDirectory />);
    expect(mockQuery).toHaveBeenCalledTimes(1);
    expect(mockQuery.mock.calls[0][0]).toMatch(/listVessels\s*\{[^}]*maxCapacityKg/);
    expect(mockQuery.mock.calls[0][0]).toMatch(/listDockings\s*\{[^}]*statusCode/);
  });

  it('groups vessels under their operator, each with its latest docking', async () => {
    const { screen, render } = await createDOM();
    await render(<OperatorDirectory />);
    await settle();
    const vulcan = screen.querySelector('section[data-operator="Vulcan Bulk Haulage"]');
    expect(vulcan?.textContent).toContain('Cinder Hauler');
    expect(vulcan?.textContent).toContain('DOCKED · b5');
    expect(vulcan?.textContent).toContain('1,730 t registered');
    const helios = screen.querySelector('section[data-operator="Helios Cargo Lines"]');
    expect(helios?.textContent).toContain('SCHEDULED · b1');
  });

  it('says so when a vessel has never docked', async () => {
    mockQuery.mockResolvedValue({ ...REGISTRY_FIXTURE, listDockings: [] });
    const { screen, render } = await createDOM();
    await render(<OperatorDirectory />);
    await settle();
    expect(screen.querySelector('[data-vessel="VR-91102"]')?.textContent).toContain('never docked');
  });

  it('narrows the registry to one operator', async () => {
    const { screen, render, userEvent } = await createDOM();
    await render(<OperatorDirectory />);
    await settle();
    const select = screen.querySelector('select') as HTMLSelectElement;
    select.value = 'Meridian Transit';
    await userEvent(select, 'change');
    expect(screen.querySelectorAll('section[data-operator]').length).toBe(1);
    expect(screen.querySelector('section[data-operator]')?.textContent).toContain('Starlark');
  });

  it('shows the failure, not an empty registry, when the BFF is down', async () => {
    mockQuery.mockRejectedValue(new Error('BFF request failed: 503 Service Unavailable'));
    const { screen, render } = await createDOM();
    await render(<OperatorDirectory />);
    await settle();
    expect(screen.textContent).toContain('Directory unavailable: BFF request failed: 503');
  });
});
