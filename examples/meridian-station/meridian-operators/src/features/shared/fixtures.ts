/**
 * Fixture rows in the BFF's camelCase shape, cut from seed/station.json so the
 * tests read the same fleet the live Harbormaster serves.
 */
import type { RegistryData } from './registry';

export const REGISTRY_FIXTURE: RegistryData = {
  listVessels: [
    { vesselRegistryNo: 'VR-88213', vesselName: 'Aurora Freight Nine', operatorName: 'Helios Cargo Lines', maxCapacityKg: 300000 },
    { vesselRegistryNo: 'VR-77045', vesselName: 'Cinder Hauler', operatorName: 'Vulcan Bulk Haulage', maxCapacityKg: 850000 },
    { vesselRegistryNo: 'VR-91102', vesselName: 'Starlark', operatorName: 'Meridian Transit', maxCapacityKg: 60000 },
    { vesselRegistryNo: 'VR-66320', vesselName: 'Pale Horizon', operatorName: 'Helios Cargo Lines', maxCapacityKg: 280000 },
    { vesselRegistryNo: 'VR-49008', vesselName: 'Iron Meridian', operatorName: 'Vulcan Bulk Haulage', maxCapacityKg: 880000 },
  ],
  listDockings: [
    { dockingId: 4019, berthId: 'b2', vesselRegistryNo: 'VR-77045', statusCode: 'DEPARTED' },
    { dockingId: 4021, berthId: 'b1', vesselRegistryNo: 'VR-88213', statusCode: 'DOCKED' },
    { dockingId: 4022, berthId: 'b2', vesselRegistryNo: 'VR-49008', statusCode: 'DOCKED' },
    { dockingId: 4024, berthId: 'b4', vesselRegistryNo: 'VR-66320', statusCode: 'ABORTED' },
    { dockingId: 4027, berthId: 'b5', vesselRegistryNo: 'VR-77045', statusCode: 'DOCKED' },
    { dockingId: 4029, berthId: 'b1', vesselRegistryNo: 'VR-66320', statusCode: 'SCHEDULED' },
  ],
};
