/**
 * The registry's shapes and the joins both capabilities share.
 *
 * Harbormaster answers in snake_case bare arrays; the BFF's namingConvention
 * transform hands them over in camelCase, so this file never sees the dialect.
 */

export interface Vessel {
  vesselRegistryNo: string;
  vesselName: string;
  operatorName: string;
  maxCapacityKg: number;
}

export interface Docking {
  dockingId: number;
  berthId: string;
  vesselRegistryNo: string;
  /** SCHEDULED | APPROACH | DOCKED | DEPARTED | ABORTED */
  statusCode: string;
}

export interface RegistryData {
  listVessels: Vessel[];
  listDockings: Docking[];
}

/** One query for both capabilities. */
export const REGISTRY_QUERY = /* GraphQL */ `
  {
    listVessels { vesselRegistryNo vesselName operatorName maxCapacityKg }
    listDockings { dockingId berthId vesselRegistryNo statusCode }
  }
`;

export const STATUS_COLOR: Record<string, string> = {
  DOCKED: '#3fb27f',
  APPROACH: '#d9a43a',
  SCHEDULED: '#5b8def',
  DEPARTED: '#5d6690',
  ABORTED: '#c33b4e',
};

/** "880 t"; "60.5 t" below a hundred tonnes. */
export function formatMass(kg: number): string {
  const t = kg / 1000;
  return `${t.toLocaleString('en-US', { maximumFractionDigits: t < 100 ? 1 : 0 })} t`;
}

/** Each vessel's most recent docking, by docking id — ids rise with time. */
export function latestDockings(dockings: Docking[]): Map<string, Docking> {
  const latest = new Map<string, Docking>();
  for (const d of dockings) {
    const seen = latest.get(d.vesselRegistryNo);
    if (!seen || d.dockingId > seen.dockingId) latest.set(d.vesselRegistryNo, d);
  }
  return latest;
}

export interface RegistryRow {
  vessel: Vessel;
  docking: Docking | undefined;
}

/** Every vessel (optionally one operator's) with its latest docking, in registry order. */
export function registryRows(data: RegistryData, operator?: string): RegistryRow[] {
  const latest = latestDockings(data.listDockings);
  return data.listVessels
    .filter((v) => !operator || v.operatorName === operator)
    .map((vessel) => ({ vessel, docking: latest.get(vessel.vesselRegistryNo) }));
}

export interface OperatorFleet {
  operatorName: string;
  vessels: number;
  capacityKg: number;
  /** Vessels whose latest docking is DOCKED. */
  alongside: number;
}

/** Per-operator totals, largest registered capacity first. */
export function operatorFleets(data: RegistryData): OperatorFleet[] {
  const fleets = new Map<string, OperatorFleet>();
  for (const { vessel, docking } of registryRows(data)) {
    const f = fleets.get(vessel.operatorName) ?? { operatorName: vessel.operatorName, vessels: 0, capacityKg: 0, alongside: 0 };
    f.vessels += 1;
    f.capacityKg += vessel.maxCapacityKg;
    if (docking?.statusCode === 'DOCKED') f.alongside += 1;
    fleets.set(vessel.operatorName, f);
  }
  return [...fleets.values()].sort((a, b) => b.capacityKg - a.capacityKg || a.operatorName.localeCompare(b.operatorName));
}

/** Operators in first-seen order, for the filter. */
export function operators(vessels: Vessel[]): string[] {
  return [...new Set(vessels.map((v) => v.operatorName))];
}
