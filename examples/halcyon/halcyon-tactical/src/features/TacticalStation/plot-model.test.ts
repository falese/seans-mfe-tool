import { PLOT_SIZE, alongBearing, beamArcPath, inBeamEnvelope, toPlot } from './plot-model';

const c = PLOT_SIZE / 2;

describe('tactical plot geometry', () => {
  it('puts our ship at the centre', () => {
    expect(toPlot({ x: 3, y: 4 }, { x: 3, y: 4 })).toEqual({ x: c, y: c });
  });

  it('draws north up and east right', () => {
    const north = toPlot({ x: 0, y: 10 }, { x: 0, y: 0 });
    const east = toPlot({ x: 10, y: 0 }, { x: 0, y: 0 });
    expect(north.y).toBeLessThan(c);
    expect(north.x).toBeCloseTo(c);
    expect(east.x).toBeGreaterThan(c);
    expect(east.y).toBeCloseTo(c);
  });

  it('agrees with itself: a bearing of 090 lies east', () => {
    const p = alongBearing(90, 10);
    expect(p).toEqual(toPlot({ x: 10, y: 0 }, { x: 0, y: 0 }));
  });

  it('knows the beam envelope: within 60° of the bow and 8 km', () => {
    expect(inBeamEnvelope(0, 30, 6)).toBe(true);
    expect(inBeamEnvelope(350, 20, 6)).toBe(true);
    expect(inBeamEnvelope(0, 90, 6)).toBe(false);
    expect(inBeamEnvelope(0, 0, 9)).toBe(false);
  });

  it('draws the arc as a closed wedge', () => {
    expect(beamArcPath(0)).toMatch(/^M .* A .* Z$/);
  });
});
