/**
 * TariffLedger Feature Tests
 */
import '@testing-library/jest-dom';
import { fireEvent, render, screen, within } from '@solidjs/testing-library';
import { ACCOUNTS, CHARGES } from '../shared/fixtures';

const mockQuery = jest.fn();
jest.mock('../../platform/bff/bff', () => ({
  query: (...args: unknown[]) => mockQuery(...args),
}));

import { TariffLedger } from './TariffLedger';

describe('TariffLedger', () => {
  beforeEach(() => mockQuery.mockReset().mockResolvedValue({ charges: CHARGES, accounts: ACCOUNTS }));

  it('asks the BFF for charges and accounts in one query', async () => {
    render(() => <TariffLedger />);
    await screen.findByText('Helios Cargo Lines');
    expect(mockQuery).toHaveBeenCalledTimes(1);
    expect(mockQuery.mock.calls[0][0]).toMatch(/charges\s*\{[^}]*amountCents/);
    expect(mockQuery.mock.calls[0][0]).toMatch(/accounts\s*\{[^}]*standing/);
  });

  it('heads each account with its standing and outstanding total', async () => {
    render(() => <TariffLedger />);
    const vulcan = (await screen.findByText('Vulcan Bulk Haulage')).closest('section') as HTMLElement;
    expect(within(vulcan).getByText('DELINQUENT')).toBeInTheDocument();
    expect(within(vulcan).getByText('CR 6,100.00 outstanding')).toBeInTheDocument();
    expect(within(vulcan).getByText('CHG-90304')).toBeInTheDocument();
  });

  it('keeps a charge billed to an account the ledger has no record of', async () => {
    render(() => <TariffLedger />);
    expect(await screen.findByText('ACC-7999 · no account record')).toBeInTheDocument();
  });

  it('narrows the rows to one charge status', async () => {
    render(() => <TariffLedger />);
    await screen.findByText('CHG-90301');
    fireEvent.change(screen.getByLabelText('Status'), { target: { value: 'DISPUTED' } });
    expect(screen.queryByText('CHG-90301')).not.toBeInTheDocument();
    expect(screen.getByText('CHG-90303')).toBeInTheDocument();
    expect(screen.queryByText('ACC-7999 · no account record')).not.toBeInTheDocument();
  });

  it('says so when the ledger cannot be read', async () => {
    mockQuery.mockReset().mockRejectedValue(new Error('upstream 503'));
    render(() => <TariffLedger />);
    expect(await screen.findByText('Ledger unavailable: upstream 503')).toBeInTheDocument();
  });
});
