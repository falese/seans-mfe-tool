/**
 * Standalone App Entry Point
 * Mounts this MFE's capabilities with solid-js/web for standalone
 * development/testing — composed into a shell, the runtime mounts them instead.
 *
 * Following REQ-RUNTIME-002: Context integration
 */

import { createSignal, For, Show, type Component } from 'solid-js';
import { Dynamic, render } from 'solid-js/web';
import { SystemError } from '@seans-mfe-tool/runtime';
import { TariffLedger } from './features/TariffLedger/TariffLedger';
import { ReceivablesSummary } from './features/ReceivablesSummary/ReceivablesSummary';

const TABS: Array<{ label: string; component: Component }> = [
  { label: "📦 TariffLedger", component: TariffLedger },
  { label: "📦 ReceivablesSummary", component: ReceivablesSummary },
];

const StandaloneApp: Component = () => {
  const [tab, setTab] = createSignal(0);

  return (
    <main style={{ 'max-width': '1200px', margin: '0 auto', padding: '32px 16px', 'font-family': 'system-ui, sans-serif' }}>
      <h1>Meridian Ledger</h1>
      <p style={{ color: '#666' }}>Module Federation MFE - Standalone Mode</p>

      <div role="tablist" aria-label="feature tabs" style={{ display: 'flex', gap: '8px', 'border-bottom': '1px solid #ddd', 'margin-top': '24px' }}>
        <For each={TABS}>
          {(t, i) => (
            <button
              role="tab"
              id={`tab-${i()}`}
              aria-selected={tab() === i()}
              aria-controls={`tabpanel-${i()}`}
              onClick={() => setTab(i())}
            >
              {t.label}
            </button>
          )}
        </For>
      </div>

      <Show when={TABS[tab()]}>
        {(t) => (
          <div role="tabpanel" id={`tabpanel-${tab()}`} aria-labelledby={`tab-${tab()}`} style={{ padding: '24px' }}>
            <Dynamic component={t().component} />
          </div>
        )}
      </Show>
    </main>
  );
};

const container = document.getElementById('root');
if (!container) {
  throw new SystemError('Root element not found');
}

render(() => <StandaloneApp />, container);
