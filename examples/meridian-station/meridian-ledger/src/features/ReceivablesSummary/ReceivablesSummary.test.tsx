/**
 * ReceivablesSummary Feature Tests
 */
import '@testing-library/jest-dom';
import { render, screen } from '@solidjs/testing-library';
import { ACCOUNTS, CHARGES } from '../shared/fixtures';

const mockQuery = jest.fn();
jest.mock('../../platform/bff/bff', () => ({
  query: (...args: unknown[]) => mockQuery(...args),
}));

import { ReceivablesSummary } from './ReceivablesSummary';

describe('ReceivablesSummary', () => {
  beforeEach(() => mockQuery.mockReset().mockResolvedValue({ charges: CHARGES, accounts: ACCOUNTS }));

  it('leads with the outstanding total', async () => {
    render(() => <ReceivablesSummary />);
    expect(await screen.findByText('CR 12,400.00')).toBeInTheDocument();
    expect(screen.getByText('outstanding')).toBeInTheDocument();
  });

  it('tallies each charge status with its count', async () => {
    render(() => <ReceivablesSummary />);
    expect(await screen.findByText('PENDING · 2')).toBeInTheDocument();
    expect(screen.getByText('DISPUTED · 2')).toBeInTheDocument();
    expect(screen.getByText('PAID · 1')).toBeInTheDocument();
  });

  it('lists accounts not in good standing, with their balance', async () => {
    render(() => <ReceivablesSummary />);
    expect(await screen.findByText('Vulcan Bulk Haulage')).toBeInTheDocument();
    expect(screen.getByText('-CR 21,500.00')).toBeInTheDocument();
    expect(screen.getByText('Lagrange Coffee')).toBeInTheDocument();
    expect(screen.queryByText('Helios Cargo Lines')).not.toBeInTheDocument();
  });

  it('says so when the ledger cannot be read', async () => {
    mockQuery.mockReset().mockRejectedValue(new Error('upstream 503'));
    render(() => <ReceivablesSummary />);
    expect(await screen.findByText('Receivables unavailable: upstream 503')).toBeInTheDocument();
  });
});
