/**
 * Remote Entry Point — domain capabilities + the ADR-056 presentation handle.
 * Generated from mfe-manifest.yaml
 */
import { createImperativeHandle, type ImperativeMountHandle } from '@seans-mfe-tool/runtime';
import { mfe, mfeReady } from './platform/base-mfe/bootstrap';
import { TariffLedger } from './features/TariffLedger/TariffLedger';
import { ReceivablesSummary } from './features/ReceivablesSummary/ReceivablesSummary';

export { TariffLedger };
export { ReceivablesSummary };

export { mfe, mfeReady };

/**
 * Presentation handle (ADR-056): a host-side Framework Provider composes this
 * MFE through the sealed port — handles.imperative.mount(element, { capability,
 * props }) → unmount. This MFE is multi-capability (TariffLedger, ReceivablesSummary);
 * the host selects one per mount, defaulting to TariffLedger.
 */
export const handles: { imperative: ImperativeMountHandle } = {
  imperative: createImperativeHandle(mfe, {
    framework: 'solid',
    mfeReady,
    defaultCapability: 'TariffLedger',
  }),
};

export { default } from './App';
