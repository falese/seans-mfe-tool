import { ALERT_LOOK, missionClock, outcomeBanner } from './bridge-model';

describe('bridge model', () => {
  it('formats the engagement clock as minutes and seconds', () => {
    expect(missionClock(0)).toBe('T+00:00');
    expect(missionClock(75)).toBe('T+01:15');
    expect(missionClock(3600)).toBe('T+60:00');
  });

  it('shows no banner while the fight is on', () => {
    expect(outcomeBanner('engaged')).toBeNull();
  });

  it('announces the outcome once it is decided', () => {
    expect(outcomeBanner('victory')?.text).toMatch(/destroyed/);
    expect(outcomeBanner('defeat')?.text).toMatch(/lost/);
  });

  it('labels each alert condition', () => {
    expect(ALERT_LOOK.battle.label).toBe('BATTLE STATIONS');
    expect(ALERT_LOOK.yellow.label).toBe('YELLOW ALERT');
  });
});
