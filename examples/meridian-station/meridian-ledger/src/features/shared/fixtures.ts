/** Test data shaped like the BFF's `charges` and `accounts` fields (a slice of seed/station.json). */
import type { Account, Charge } from './ledger';

export const ACCOUNTS: Account[] = [
  { accountId: 'ACC-7001', displayName: 'Helios Cargo Lines', accountType: 'OPERATOR', standing: 'GOOD', balanceCents: 1250000, currency: 'CR' },
  { accountId: 'ACC-7002', displayName: 'Vulcan Bulk Haulage', accountType: 'OPERATOR', standing: 'DELINQUENT', balanceCents: -2150000, currency: 'CR' },
  { accountId: 'ACC-7107', displayName: 'Lagrange Coffee', accountType: 'MERCHANT', standing: 'DELINQUENT', balanceCents: -96000, currency: 'CR' },
];

export const CHARGES: Charge[] = [
  { chargeId: 'CHG-90301', dockingRef: 'DCK-004021', accountId: 'ACC-7001', chargeType: 'DOCKING_FEE', amountCents: 480000, currency: 'CR', status: 'PENDING' },
  { chargeId: 'CHG-90303', dockingRef: 'DCK-004021', accountId: 'ACC-7001', chargeType: 'HAZMAT_SURCHARGE', amountCents: 150000, currency: 'CR', status: 'DISPUTED' },
  { chargeId: 'CHG-90304', dockingRef: 'DCK-004022', accountId: 'ACC-7002', chargeType: 'DOCKING_FEE', amountCents: 520000, currency: 'CR', status: 'PENDING' },
  { chargeId: 'CHG-90308', dockingRef: 'DCK-004027', accountId: 'ACC-7002', chargeType: 'HAZMAT_SURCHARGE', amountCents: 90000, currency: 'CR', status: 'DISPUTED' },
  { chargeId: 'CHG-90306', dockingRef: 'DCK-004025', accountId: 'ACC-7999', chargeType: 'DOCKING_FEE', amountCents: 310000, currency: 'CR', status: 'PAID' },
];
