import { callHeading, headingFromPoint, normalize, onRose } from './helm-model';

describe('helm model', () => {
  it('normalizes headings into 0–359', () => {
    expect(normalize(370)).toBe(10);
    expect(normalize(-15)).toBe(345);
    expect(normalize(360)).toBe(0);
  });

  it('reads a click on the rose as a heading', () => {
    expect(headingFromPoint(0, -10)).toBe(0);
    expect(headingFromPoint(10, 0)).toBe(90);
    expect(headingFromPoint(0, 10)).toBe(180);
    expect(headingFromPoint(-10, 0)).toBe(270);
  });

  it('calls headings in three digits', () => {
    expect(callHeading(5)).toBe('005');
    expect(callHeading(-90)).toBe('270');
  });

  it('places a heading on the rose', () => {
    const east = onRose(90, 10, 50, 50);
    expect(east.x).toBeCloseTo(60);
    expect(east.y).toBeCloseTo(50);
  });
});
