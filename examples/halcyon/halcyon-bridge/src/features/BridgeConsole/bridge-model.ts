/**
 * What the bridge shows, decided away from React so it can be tested alone.
 */
export type Alert = 'normal' | 'yellow' | 'battle';
export type Outcome = 'engaged' | 'victory' | 'defeat';

export interface Status {
  tick: number;
  paused: boolean;
  speed: number;
  outcome: Outcome;
  alert: Alert;
}

export interface LogEntry {
  tick: number;
  level: 'info' | 'warn' | 'alert';
  text: string;
}

export const ALERT_LOOK: Record<Alert, { label: string; color: string }> = {
  normal: { label: 'CONDITION GREEN', color: '#3fbf8a' },
  yellow: { label: 'YELLOW ALERT', color: '#e0b43c' },
  battle: { label: 'BATTLE STATIONS', color: '#e5484d' },
};

export const LEVEL_COLOR: Record<LogEntry['level'], string> = {
  info: '#9fb3d9',
  warn: '#e0b43c',
  alert: '#e5484d',
};

/** The engagement clock: one tick is one second of ship time. */
export function missionClock(tick: number): string {
  const m = Math.floor(tick / 60);
  const s = tick % 60;
  return `T+${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

/** The banner across the bridge once the fight is decided; null while it is not. */
export function outcomeBanner(outcome: Outcome): { text: string; color: string } | null {
  if (outcome === 'victory') return { text: 'Contact destroyed. The ship is yours, Captain.', color: '#3fbf8a' };
  if (outcome === 'defeat') return { text: 'Hull breach. Halcyon is lost.', color: '#e5484d' };
  return null;
}

/** The clock speeds the simulation accepts. */
export const SPEEDS = [1, 2, 4] as const;
