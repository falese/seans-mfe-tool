/**
 * State-key patterns (ADR-132 §1) — the single source.
 *
 * A control-plane state key is dot-separated segments of letters, digits, `-`
 * and `_` (`halcyon.dirty.shields`). A manifest's `refetchOn` lists keys like
 * that, and may end in one `.*` segment to match any longer key under that
 * prefix (`halcyon.alert.*` matches `halcyon.alert.battle`, not
 * `halcyon.alert` itself). No other wildcard exists.
 *
 * Consumed at both ends: `@seans-mfe/dsl` validates `data.queries[].refetchOn`
 * with `isStateKeyPattern`, and the runtime decides which named queries a
 * delivered key makes stale with `stateKeyMatches`. One definition, so what
 * can be declared and what can match never split.
 *
 * Pure and dependency-free: `@seans-mfe/contracts` is zero-dependency by
 * invariant (ADR-061).
 */

/** One segment of a state key. */
export const STATE_KEY_SEGMENT_SOURCE = '[A-Za-z0-9_-]+';

/** A full state key, e.g. `halcyon.dirty.shields`. */
export const STATE_KEY = new RegExp(`^${STATE_KEY_SEGMENT_SOURCE}(?:\\.${STATE_KEY_SEGMENT_SOURCE})*$`);

/** A `refetchOn` pattern: a key, optionally followed by one `.*` segment. */
export const STATE_KEY_PATTERN = new RegExp(
  `^${STATE_KEY_SEGMENT_SOURCE}(?:\\.${STATE_KEY_SEGMENT_SOURCE})*(?:\\.\\*)?$`
);

/** True when `pattern` is a valid `refetchOn` entry. */
export function isStateKeyPattern(pattern: string): boolean {
  return STATE_KEY_PATTERN.test(pattern);
}

/**
 * True when `key` is matched by `pattern`. An exact pattern matches only an
 * equal key; `prefix.*` matches any key with at least one more segment after
 * `prefix`. An invalid pattern matches nothing.
 */
export function stateKeyMatches(pattern: string, key: string): boolean {
  if (!isStateKeyPattern(pattern)) return false;
  if (pattern.endsWith('.*')) {
    const prefix = pattern.slice(0, -1); // keeps the trailing dot
    return key.length > prefix.length && key.startsWith(prefix);
  }
  return pattern === key;
}
