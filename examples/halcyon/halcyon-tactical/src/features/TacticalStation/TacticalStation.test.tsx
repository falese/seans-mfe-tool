/**
 * TacticalStation — named queries in, orders out, refusals shown as given.
 */
import '@testing-library/jest-dom';
import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';

type Listener = (result: { data: unknown }) => void;
const listeners = new Map<string, Listener>();
const answers: Record<string, unknown> = {
  plot: {
    getContacts: {
      ship: { x: 0, y: 0, heading: 0 },
      contacts: [{ id: 'K-1', kind: 'cruiser', allegiance: 'hostile', identified: true, x: 0, y: 6, heading: 180, range: 6, bearing: 0, shields: 80, hull: 120 }],
    },
  },
  weapons: { getWeapons: { beamCharge: 40, beamsReady: false, torpedoes: 4, target: null, targetRange: null, solution: false, solutionReason: 'No target.' } },
  shields: { getShields: { fore: 100, starboard: 100, aft: 20, port: 100, reinforce: null } },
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

import { TacticalStation } from './TacticalStation';

const settle = async () => {
  for (let i = 0; i < 20; i++) await Promise.resolve();
};

describe('TacticalStation', () => {
  beforeEach(() => mutate.mockReset());

  it('plots the contact and the shield facings', async () => {
    const { container } = render(<TacticalStation />);
    await act(settle);
    expect(container.querySelector('[data-contact="K-1"]')).toHaveTextContent('K-1 cruiser 6.0km');
    expect(container.querySelector('[data-facing="aft"]')).toHaveStyle({ width: '20%' });
  });

  it('locks a contact when it is clicked', async () => {
    mutate.mockResolvedValue({ setTarget: { accepted: true, applyAtTick: 12 } });
    const { container } = render(<TacticalStation />);
    await act(settle);
    fireEvent.click(container.querySelector('[data-contact="K-1"]') as Element);
    await act(settle);
    expect(mutate).toHaveBeenCalledWith(expect.stringContaining('setTarget'), { c: 'K-1' });
    expect(screen.getByTestId('reply')).toHaveTextContent('Aye, Captain — on tick 12.');
  });

  it('shows a refusal in the officer’s words', async () => {
    mutate.mockResolvedValue({ fireBeams: { accepted: false, reason: 'Beams are still charging (40%).' } });
    render(<TacticalStation />);
    await act(settle);
    fireEvent.click(screen.getByText('Fire beams'));
    await act(settle);
    expect(screen.getByTestId('reply')).toHaveTextContent('Beams are still charging (40%).');
  });

  it('follows a refetched target lock', async () => {
    render(<TacticalStation />);
    await act(settle);
    act(() => listeners.get('weapons')?.({ data: { getWeapons: { beamCharge: 100, beamsReady: true, torpedoes: 4, target: 'K-1', targetRange: 6, solution: true, solutionReason: null } } }));
    expect(screen.getByTestId('target')).toHaveTextContent('K-1');
    expect(screen.getByText('Firing solution.')).toBeInTheDocument();
  });
});
