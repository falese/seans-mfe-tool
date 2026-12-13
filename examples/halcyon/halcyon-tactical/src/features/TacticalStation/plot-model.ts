/**
 * The tactical plot's geometry: kilometres around our ship to SVG pixels.
 * Bearings are degrees clockwise from north, as the simulation reports them.
 */
export const PLOT_SIZE = 440;
export const PLOT_RADIUS_KM = 20;
/** The beam's reach and half-arc, as the simulation enforces them. */
export const BEAM_RANGE_KM = 8;
export const BEAM_HALF_ARC = 60;

export interface Point {
  x: number;
  y: number;
}

const scale = (PLOT_SIZE / 2) / PLOT_RADIUS_KM;

/** A world position relative to our ship, on the plot; north is up. */
export function toPlot(world: Point, ship: Point): Point {
  return {
    x: PLOT_SIZE / 2 + (world.x - ship.x) * scale,
    y: PLOT_SIZE / 2 - (world.y - ship.y) * scale,
  };
}

/** The point `km` out from the plot's centre along a bearing. */
export function alongBearing(bearing: number, km: number): Point {
  const r = (bearing * Math.PI) / 180;
  return { x: PLOT_SIZE / 2 + Math.sin(r) * km * scale, y: PLOT_SIZE / 2 - Math.cos(r) * km * scale };
}

/** The SVG path of the beam's firing arc for a heading. */
export function beamArcPath(heading: number): string {
  const from = alongBearing(heading - BEAM_HALF_ARC, BEAM_RANGE_KM);
  const to = alongBearing(heading + BEAM_HALF_ARC, BEAM_RANGE_KM);
  const r = BEAM_RANGE_KM * scale;
  const c = PLOT_SIZE / 2;
  return `M ${c} ${c} L ${from.x.toFixed(1)} ${from.y.toFixed(1)} A ${r} ${r} 0 0 1 ${to.x.toFixed(1)} ${to.y.toFixed(1)} Z`;
}

/** Whether a contact at this bearing and range can be hit by the beams now. */
export function inBeamEnvelope(heading: number, bearing: number, rangeKm: number): boolean {
  const off = Math.abs(((bearing - heading + 540) % 360) - 180);
  return off <= BEAM_HALF_ARC && rangeKm <= BEAM_RANGE_KM;
}
