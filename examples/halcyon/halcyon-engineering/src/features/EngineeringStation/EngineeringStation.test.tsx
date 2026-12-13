/**
 * EngineeringStation — drafts an allocation, orders it, shows the answer.
 */
import '@testing-library/jest-dom';
import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';

type Listener = (result: { data: unknown }) => void;
const listeners = new Map<string, Listener>();
const power = (overrides: Record<string, unknown> = {}) => ({
  getPower: {
    capacity: 100,
    lifeSupport: 10,
    available: 90,
    allocation: { shields: 20, weapons: 20, engines: 30, sensors: 20 },
    delivered: { shields: 20, weapons: 20, engines: 30, sensors: 20 },
    overload: false,
    heat: 0,
    scram: 0,
    ...overrides,
  },
});
const answers: Record<string, unknown> = {
  power: power(),
  damage: { getHull: { hull: 100, systems: { shields: 1, weapons: 1, engines: 0.5, sensors: 1 } } },
};

jest.mock('../../platform/base-mfe/bootstrap', () => ({
  mfe: {
    onQueryResult: (name: string, listener: Listener) => {
      listeners.set(name, listener);
      return () => listeners.delete(name);
    },
    query: async (ctx: { inputs: { name: string } }) => {
      const result = { data: answers[ctx.inputs.name] };
      listeners.get(ctx.inputs.name)?.(result);
      return result;
    },
  },
}));

const mutate = jest.fn();
jest.mock('../../platform/bff/bff', () => ({ mutate: (...args: unknown[]) => mutate(...args) }));

import { EngineeringStation } from './EngineeringStation';

const settle = async () => {
  for (let i = 0; i < 20; i++) await Promise.resolve();
};

describe('EngineeringStation', () => {
  beforeEach(() => mutate.mockReset());

  it('shows the budget and the damage', async () => {
    const { container } = render(<EngineeringStation />);
    await act(settle);
    expect(screen.getByTestId('budget')).toHaveTextContent('90 available · 0 unassigned');
    expect(container.querySelector('[data-system="engines"]')).toHaveTextContent('engines 50%');
  });

  it('warns before an over-budget order, and orders a preset', async () => {
    mutate.mockResolvedValue({ setAllocation: { accepted: true, applyAtTick: 7 } });
    render(<EngineeringStation />);
    await act(settle);
    fireEvent.change(screen.getByLabelText('weapons'), { target: { value: '40' } });
    expect(screen.getByTestId('budget')).toHaveTextContent('20 over');
    fireEvent.click(screen.getByText('Battle stations'));
    fireEvent.click(screen.getByText('Order allocation'));
    await act(settle);
    expect(mutate).toHaveBeenCalledWith(expect.stringContaining('setAllocation'), { a: { shields: 40, weapons: 45, engines: 4, sensors: 0 } });
    expect(screen.getByTestId('reply')).toHaveTextContent('Aye — on tick 7.');
  });

  it('keeps the draft while editing, even when the ship refetches', async () => {
    render(<EngineeringStation />);
    await act(settle);
    fireEvent.change(screen.getByLabelText('sensors'), { target: { value: '0' } });
    act(() => listeners.get('power')?.({ data: power({ heat: 50 }) }));
    expect(screen.getByLabelText('sensors')).toHaveValue('0');
  });

  it('reports a SCRAM', async () => {
    render(<EngineeringStation />);
    await act(settle);
    act(() => listeners.get('power')?.({ data: power({ scram: 12, heat: 100 }) }));
    expect(screen.getByTestId('scram')).toHaveTextContent('restart in 12s');
  });
});
