/**
 * HelmStation — reads the helm through a named query, orders courses.
 */
import '@testing-library/jest-dom';
import { fireEvent, render, screen } from '@solidjs/testing-library';

type Listener = (result: { data: unknown }) => void;
const mockListeners = new Map<string, Listener>();
const mockHelm = (o: Record<string, number> = {}) => ({ getHelm: { x: 0, y: 0, heading: 10, targetHeading: 10, speed: 0.12, throttle: 0.5, maxSpeed: 0.3, ...o } });

jest.mock('../../platform/base-mfe/bootstrap', () => ({
  mfe: {
    onQueryResult: (name: string, listener: Listener) => {
      mockListeners.set(name, listener);
      return () => mockListeners.delete(name);
    },
    query: async (ctx: { inputs: { name: string } }) => {
      const result = { data: mockHelm() };
      mockListeners.get(ctx.inputs.name)?.(result);
      return result;
    },
  },
}));

const mockMutate = jest.fn();
jest.mock('../../platform/bff/bff', () => ({ mutate: (...args: unknown[]) => mockMutate(...args) }));

import { HelmStation } from './HelmStation';

const settle = async () => {
  for (let i = 0; i < 20; i++) await Promise.resolve();
};

describe('HelmStation', () => {
  beforeEach(() => mockMutate.mockReset());

  it('shows heading and speed against the engines’ limit', async () => {
    render(() => <HelmStation />);
    await settle();
    expect(screen.getByTestId('heading')).toHaveTextContent('010');
    expect(screen.getByTestId('speed')).toHaveTextContent('0.12 / 0.30 km/s');
  });

  it('follows a refetched heading', async () => {
    render(() => <HelmStation />);
    await settle();
    mockListeners.get('helm')?.({ data: mockHelm({ heading: 95, targetHeading: 120 }) });
    expect(screen.getByTestId('heading')).toHaveTextContent('095');
    expect(screen.getByTestId('helm')).toHaveTextContent('→ 120');
  });

  it('orders a turn and a throttle', async () => {
    mockMutate.mockResolvedValue({ setCourse: { accepted: true, applyAtTick: 4 } });
    render(() => <HelmStation />);
    await settle();
    fireEvent.click(screen.getByText('15 ▶'));
    expect(mockMutate).toHaveBeenLastCalledWith(expect.stringContaining('setCourse'), { h: 25, t: 0.5 });
    fireEvent.click(screen.getByText('All stop'));
    expect(mockMutate).toHaveBeenLastCalledWith(expect.stringContaining('setCourse'), { h: 10, t: 0 });
    await settle();
    expect(screen.getByTestId('reply')).toHaveTextContent('Aye — coming about on tick 4.');
  });

  it('shows a refusal in the helmsman’s words', async () => {
    mockMutate.mockResolvedValue({ setCourse: { accepted: false, reason: 'Throttle must be between 0 and 1.' } });
    render(() => <HelmStation />);
    await settle();
    fireEvent.click(screen.getByText('All stop'));
    await settle();
    expect(screen.getByTestId('reply')).toHaveTextContent('Throttle must be between 0 and 1.');
  });
});
