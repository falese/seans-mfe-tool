/**
 * Mounts the bridge, and each station into the bridge slot named for it, as
 * the control plane's halcyon.root route does (control-plane.yaml).
 */
import React from 'react';
import { createRoot } from 'react-dom/client';
import { render as renderSolid } from 'solid-js/web';
import { BridgeConsole } from '../../halcyon-bridge/src/features/BridgeConsole/BridgeConsole';
import { TacticalStation } from '../../halcyon-tactical/src/features/TacticalStation/TacticalStation';
import { EngineeringStation } from '../../halcyon-engineering/src/features/EngineeringStation/EngineeringStation';
import { HelmStation } from '../../halcyon-helm/src/features/HelmStation/HelmStation';
import { ready } from './ship';

const mounted = new Set<string>();
const MOUNT: Record<string, (el: HTMLElement) => void> = {
  helm: (el) => renderSolid(() => HelmStation({}), el),
  tactical: (el) => createRoot(el).render(<TacticalStation />),
  engineering: (el) => createRoot(el).render(<EngineeringStation />),
};

function provideSlot(id: string, el: HTMLElement | null): void {
  if (!el || mounted.has(id) || !MOUNT[id]) return;
  mounted.add(id);
  MOUNT[id](el);
}

const root = document.getElementById('bridge') as HTMLElement;
ready
  .then(() => createRoot(root).render(<BridgeConsole provideSlot={provideSlot} />))
  .catch((e: unknown) => {
    root.textContent = `The simulation could not start in this browser: ${e instanceof Error ? e.message : String(e)}`;
  });
