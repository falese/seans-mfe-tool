/**
 * BridgeConsole — reads through named queries, and re-renders when the
 * runtime delivers a refetched result (ADR-132).
 */
import '@testing-library/jest-dom';
import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';

type Listener = (result: { data: unknown }) => void;
const listeners = new Map<string, Listener>();
const answers: Record<string, unknown> = {
  bridgeStatus: { getStatus: { tick: 75, paused: false, speed: 1, outcome: 'engaged', alert: 'battle' } },
  shipsLog: { getLog: { entries: [{ tick: 3, level: 'alert', text: 'Incoming fire.' }] } },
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

const mutate = jest.fn().mockResolvedValue({});
jest.mock('../../platform/bff/bff', () => ({ mutate: (...args: unknown[]) => mutate(...args) }));

import { BridgeConsole } from './BridgeConsole';

const settle = async () => {
  for (let i = 0; i < 20; i++) await Promise.resolve();
};

describe('BridgeConsole', () => {
  it('shows the alert condition, the clock and the log', async () => {
    render(<BridgeConsole />);
    await act(settle);
    expect(screen.getByTestId('alert')).toHaveTextContent('BATTLE STATIONS');
    expect(screen.getByTestId('clock')).toHaveTextContent('T+01:15');
    expect(screen.getByTestId('log')).toHaveTextContent('Incoming fire.');
  });

  it('re-renders when a refetched status arrives', async () => {
    render(<BridgeConsole />);
    await act(settle);
    act(() => listeners.get('bridgeStatus')?.({ data: { getStatus: { tick: 90, paused: true, speed: 2, outcome: 'victory', alert: 'normal' } } }));
    expect(screen.getByTestId('clock')).toHaveTextContent('T+01:30');
    expect(screen.getByTestId('outcome')).toHaveTextContent('Contact destroyed');
  });

  it('orders the clock paused', async () => {
    render(<BridgeConsole />);
    await act(settle);
    fireEvent.click(screen.getByText('Pause'));
    expect(mutate).toHaveBeenCalledWith(expect.stringContaining('setClock'), { p: true });
  });
});
