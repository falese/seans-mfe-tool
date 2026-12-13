/**
 * Qwik subpath entry for @seans-mfe-tool/runtime (ADR-132).
 *
 * Import as: import { QwikRemoteMFE } from '@seans-mfe-tool/runtime/qwik'
 *
 * Separate from the main index for the same reason as './react', './angular'
 * and './solid' (ADR-056 layer 5): the barrel stays polyglot. The class
 * imports no Qwik — the MFE injects its own compiled host — but the subpath
 * keeps every lane's surface the same shape. Mirrors `solid.ts`.
 */
export { QwikRemoteMFE } from './qwik-remote-mfe';
export type { QwikBindings, QwikFallback, QwikMount } from './qwik-remote-mfe';
