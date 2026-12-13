/**
 * Solid subpath entry for @seans-mfe-tool/runtime (ADR-130).
 *
 * Import as: import { SolidRemoteMFE } from '@seans-mfe-tool/runtime/solid'
 *
 * Separate from the main index for the same reason as './react' and
 * './angular' (ADR-056 layer 5): the barrel stays polyglot, so a React or
 * Angular MFE never has to resolve 'solid-js'. (The
 * class imports no Solid either — the MFE injects its own — but the subpath
 * keeps the barrel's surface the same shape for all three lanes.) Mirrors `react.ts` and
 * `angular.ts` — if you add something here, ask whether they need it too.
 */
export { SolidRemoteMFE } from './solid-remote-mfe';
export type { SolidBindings } from './solid-remote-mfe';
