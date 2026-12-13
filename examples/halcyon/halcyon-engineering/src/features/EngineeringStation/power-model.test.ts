import { PRESETS, headroom, presetFor, total, withSystem } from './power-model';

const a = { shields: 20, weapons: 20, engines: 30, sensors: 20 };

describe('power model', () => {
  it('totals and reports headroom', () => {
    expect(total(a)).toBe(90);
    expect(headroom(a, 90)).toBe(0);
    expect(headroom(withSystem(a, 'weapons', 35), 90)).toBe(-15);
  });

  it('never sets a system below zero', () => {
    expect(withSystem(a, 'sensors', -10).sensors).toBe(0);
  });

  it('scales a preset to the reactor and never exceeds it', () => {
    for (const available of [90, 115, 1]) {
      for (const shares of Object.values(PRESETS)) {
        expect(total(presetFor(shares, available))).toBeLessThanOrEqual(available);
      }
    }
    expect(presetFor(PRESETS['Battle stations'], 100)).toEqual({ shields: 45, weapons: 50, engines: 5, sensors: 0 });
  });
});
