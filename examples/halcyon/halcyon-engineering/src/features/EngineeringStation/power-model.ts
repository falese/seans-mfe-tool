/**
 * Engineering's arithmetic: how a draft allocation fits the reactor.
 * The simulation is the authority — it refuses an allocation over budget —
 * this only tells the engineer before they ask.
 */
export const SYSTEMS = ['shields', 'weapons', 'engines', 'sensors'] as const;
export type System = (typeof SYSTEMS)[number];
export type Allocation = Record<System, number>;

export function total(a: Allocation): number {
  return SYSTEMS.reduce((sum, s) => sum + a[s], 0);
}

/** Power left to assign; negative when the draft is over budget. */
export function headroom(a: Allocation, available: number): number {
  return available - total(a);
}

/** Set one system, clamped at zero. */
export function withSystem(a: Allocation, system: System, value: number): Allocation {
  return { ...a, [system]: Math.max(0, Math.round(value)) };
}

/** Standing orders, as shares of whatever the reactor can give. */
export const PRESETS: Record<string, Allocation> = {
  Cruise: { shields: 25, weapons: 15, engines: 40, sensors: 20 },
  Balanced: { shields: 25, weapons: 25, engines: 25, sensors: 25 },
  'Battle stations': { shields: 45, weapons: 50, engines: 5, sensors: 0 },
  'Evasive': { shields: 40, weapons: 0, engines: 55, sensors: 5 },
};

/** A preset scaled to the power available, never over it. */
export function presetFor(shares: Allocation, available: number): Allocation {
  const sum = total(shares);
  const scaled = SYSTEMS.map((s) => Math.floor((shares[s] / sum) * available));
  return { shields: scaled[0], weapons: scaled[1], engines: scaled[2], sensors: scaled[3] };
}
