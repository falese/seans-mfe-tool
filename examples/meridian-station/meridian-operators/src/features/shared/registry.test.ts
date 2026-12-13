import { describe, expect, it } from 'vitest';
import { REGISTRY_FIXTURE } from './fixtures';
import { formatMass, latestDockings, operatorFleets, registryRows } from './registry';

describe('formatMass', () => {
  it('reads tonnes, with a thousands separator', () => {
    expect(formatMass(880000)).toBe('880 t');
    expect(formatMass(1730000)).toBe('1,730 t');
    expect(formatMass(60500)).toBe('60.5 t');
  });
});

describe('latestDockings', () => {
  it('keeps each vessel’s most recent docking — a newer one replaces a departure', () => {
    const latest = latestDockings(REGISTRY_FIXTURE.listDockings);
    expect(latest.get('VR-77045')).toMatchObject({ dockingId: 4027, berthId: 'b5', statusCode: 'DOCKED' });
    expect(latest.get('VR-66320')).toMatchObject({ dockingId: 4029, statusCode: 'SCHEDULED' });
  });
});

describe('registryRows', () => {
  it('joins every vessel to its latest docking; a vessel never docked has none', () => {
    const rows = registryRows({ ...REGISTRY_FIXTURE, listDockings: REGISTRY_FIXTURE.listDockings.filter((d) => d.vesselRegistryNo !== 'VR-91102') });
    expect(rows.find((r) => r.vessel.vesselRegistryNo === 'VR-91102')?.docking).toBeUndefined();
    expect(rows.find((r) => r.vessel.vesselRegistryNo === 'VR-49008')?.docking?.berthId).toBe('b2');
  });

  it('filters by operator', () => {
    const rows = registryRows(REGISTRY_FIXTURE, 'Helios Cargo Lines');
    expect(rows.map((r) => r.vessel.vesselName)).toEqual(['Aurora Freight Nine', 'Pale Horizon']);
  });
});

describe('operatorFleets', () => {
  it('totals vessels, capacity and vessels alongside per operator, largest capacity first', () => {
    const fleets = operatorFleets(REGISTRY_FIXTURE);
    expect(fleets.map((f) => f.operatorName)).toEqual(['Vulcan Bulk Haulage', 'Helios Cargo Lines', 'Meridian Transit']);
    expect(fleets[0]).toEqual({ operatorName: 'Vulcan Bulk Haulage', vessels: 2, capacityKg: 1730000, alongside: 2 });
    expect(fleets[1]).toEqual({ operatorName: 'Helios Cargo Lines', vessels: 2, capacityKg: 580000, alongside: 1 });
    expect(fleets[2].alongside).toBe(0);
  });
});
