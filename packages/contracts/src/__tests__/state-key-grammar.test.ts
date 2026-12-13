/**
 * State-key patterns (ADR-132 §1): what a manifest's `refetchOn` may say, and
 * how a pattern matches a key. One definition, consumed by `@seans-mfe/dsl`
 * at design time and by the runtime when a key arrives. Refs #484.
 */
import { isStateKeyPattern, stateKeyMatches } from '../state-key-grammar';

describe('isStateKeyPattern', () => {
  it('accepts dot-separated keys', () => {
    for (const p of ['halcyon.dirty.shields', 'meridian.open.docking', 'a.b', 'abc-kids.play_flappy', 'x']) {
      expect(isStateKeyPattern(p)).toBe(true);
    }
  });

  it('accepts one trailing * as a whole segment', () => {
    expect(isStateKeyPattern('halcyon.alert.*')).toBe(true);
    expect(isStateKeyPattern('halcyon.*')).toBe(true);
  });

  it('rejects empty segments, wildcards anywhere else, placeholders and spaces', () => {
    for (const p of [
      '',
      '*',
      '.halcyon',
      'halcyon.',
      'halcyon..dirty',
      'halcyon.*.shields',
      'halcyon.al*',
      'halcyon.**',
      'halcyon.deck.{id}',
      'halcyon dirty',
      'halcyon/dirty',
    ]) {
      expect(isStateKeyPattern(p)).toBe(false);
    }
  });
});

describe('stateKeyMatches', () => {
  it('matches an exact key only when equal', () => {
    expect(stateKeyMatches('halcyon.dirty.shields', 'halcyon.dirty.shields')).toBe(true);
    expect(stateKeyMatches('halcyon.dirty.shields', 'halcyon.dirty.shield')).toBe(false);
    expect(stateKeyMatches('halcyon.dirty.shields', 'halcyon.dirty.shields.fore')).toBe(false);
  });

  it('matches a trailing * against one or more further segments', () => {
    expect(stateKeyMatches('halcyon.alert.*', 'halcyon.alert.battle')).toBe(true);
    expect(stateKeyMatches('halcyon.alert.*', 'halcyon.alert.battle.deck3')).toBe(true);
  });

  it('does not let * match the prefix itself or a lookalike prefix', () => {
    expect(stateKeyMatches('halcyon.alert.*', 'halcyon.alert')).toBe(false);
    expect(stateKeyMatches('halcyon.alert.*', 'halcyon.alerts.battle')).toBe(false);
  });

  it('never matches with an invalid pattern', () => {
    expect(stateKeyMatches('halcyon.*.shields', 'halcyon.dirty.shields')).toBe(false);
  });
});
