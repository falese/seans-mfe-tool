/**
 * Standalone App Entry Point
 * Mounts this MFE's capabilities with Qwik's render() for standalone
 * development/testing — composed into a shell, the runtime mounts them instead.
 *
 * Following REQ-RUNTIME-002: Context integration
 */

import { component$, render, useSignal, type Component } from '@builder.io/qwik';
import '@builder.io/qwik/qwikloader.js';
import { SystemError } from '@seans-mfe-tool/runtime';
import { OperatorDirectory } from './features/OperatorDirectory/OperatorDirectory';
import { OperatorFleet } from './features/OperatorFleet/OperatorFleet';

const TABS: Array<{ label: string; component: Component<Record<string, unknown>> }> = [
  { label: "📦 OperatorDirectory", component: OperatorDirectory as Component<Record<string, unknown>> },
  { label: "📦 OperatorFleet", component: OperatorFleet as Component<Record<string, unknown>> },
];

const StandaloneApp = component$(() => {
  const tab = useSignal(0);
  const Current = TABS[tab.value]?.component;

  return (
    <main style={{ 'max-width': '1200px', margin: '0 auto', padding: '32px 16px', 'font-family': 'system-ui, sans-serif' }}>
      <h1>Meridian Operators</h1>
      <p style={{ color: '#666' }}>Qwik MFE - Standalone Mode</p>

      <div role="tablist" aria-label="feature tabs" style={{ display: 'flex', gap: '8px', 'border-bottom': '1px solid #ddd', 'margin-top': '24px' }}>
        {TABS.map((t, i) => (
          <button
            key={t.label}
            role="tab"
            id={`tab-${i}`}
            aria-selected={tab.value === i}
            aria-controls={`tabpanel-${i}`}
            onClick$={() => (tab.value = i)}
          >
            {t.label}
          </button>
        ))}
      </div>

      {Current && (
        <div role="tabpanel" id={`tabpanel-${tab.value}`} aria-labelledby={`tab-${tab.value}`} style={{ padding: '24px' }}>
          <Current />
        </div>
      )}
    </main>
  );
});

const container = document.getElementById('root');
if (!container) {
  throw new SystemError('Root element not found');
}

render(container, <StandaloneApp />);
