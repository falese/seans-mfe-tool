/**
 * Helm arithmetic: headings are degrees clockwise from north, 0–359.
 */
export function normalize(heading: number): number {
  return ((Math.round(heading) % 360) + 360) % 360;
}

/** The heading of a click on the compass rose, from the rose's centre. */
export function headingFromPoint(dx: number, dy: number): number {
  // Screen y grows downward; north is up.
  return normalize((Math.atan2(dx, -dy) * 180) / Math.PI);
}

/** A heading as the helm calls it: three digits. */
export function callHeading(heading: number): string {
  return String(normalize(heading)).padStart(3, '0');
}

/** The point on a circle of radius r at a heading, around (cx, cy). */
export function onRose(heading: number, r: number, cx: number, cy: number): { x: number; y: number } {
  const rad = (heading * Math.PI) / 180;
  return { x: cx + Math.sin(rad) * r, y: cy - Math.cos(rad) * r };
}
