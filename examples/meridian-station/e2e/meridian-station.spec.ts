import { test, expect } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';

/**
 * Meridian Station smoke suite. Assumes the full stack is running and
 * registered (docker compose up + register-station.sh, or scripts/dev-up.sh
 * — see STATION-DEMO.md). The suite drives the same path a demo does:
 * compose the console, open every domain, watch live data arrive.
 */

const scripts = join(__dirname, '..', 'scripts');
const fire = (script: string, ...args: string[]) =>
  execFileSync(join(scripts, script), args, { stdio: 'ignore' });

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await expect(page.getByText('control plane: connected')).toBeVisible({ timeout: 15_000 });
  fire('console.sh');
  await expect(page.getByText('Docking Control')).toBeVisible({ timeout: 20_000 });
});

test('console composes with the keyed berth strip', async ({ page }) => {
  await expect(page.getByText('Meridian Station', { exact: false }).first()).toBeVisible();
  // Six keyed slots; the strip fills itself through six control-plane round trips.
  // DeclaredSlot stamps data-declared-slot on every provided region (ADR-072),
  // so the strip is addressed by its declared ids rather than a bespoke attribute.
  await expect(page.locator('[data-declared-slot^="berth."]')).toHaveCount(6);
  await expect(page.locator('[data-declared-slot^="berth."] .tile')).toHaveCount(6, {
    timeout: 60_000,
  });
});

test('docking: one action fills main and status', async ({ page }) => {
  await page.getByText('Docking Control').click();
  await expect(page.getByText('Docking Board')).toBeVisible({ timeout: 30_000 });
  await expect(page.getByText('Traffic Log')).toBeVisible();
  // Two-source join: live ledger money against harbormaster occupancy.
  await expect(page.getByText('₢', { exact: false }).first()).toBeVisible({ timeout: 15_000 });
  await expect(page.getByText('DISPUTED').first()).toBeVisible();
});

test('cargo: the split document shows its valuation gap', async ({ page }) => {
  await page.getByText('Cargo Operations').click();
  await expect(page.getByText('Cargo Manifest')).toBeVisible({ timeout: 30_000 });
  await expect(page.getByText('valuation pending — finance')).toBeVisible({ timeout: 15_000 });
  await expect(page.getByText('Hazardous Cargo Aboard')).toBeVisible();
});

test('arrivals: vessels with their operator\'s standing, passengers by arrival', async ({ page }) => {
  await page.getByText('Arrivals Desk').click();
  // One action, two rules: the registry into main, the manifest into the status rail.
  const registry = page.locator('[data-smt-capability="VesselRegistry"]');
  const manifest = page.locator('[data-smt-capability="PassengerManifest"]');
  await expect(registry.getByText('Vessel Registry')).toBeVisible({ timeout: 30_000 });
  await expect(manifest.getByText('Passenger Manifest')).toBeVisible({ timeout: 30_000 });
  // Harbormaster vessels joined to StellarLedger accounts by operator name.
  await expect(registry.getByText('8 vessels · 2 with a delinquent operator')).toBeVisible({ timeout: 15_000 });
  await expect(registry.locator('tr', { hasText: 'Cinder Hauler' }).getByText('DELINQUENT')).toBeVisible();
  // StationOS passengers grouped by the Harbormaster docking they arrived on.
  await expect(manifest.getByText('DCK-004025 · VR-91102')).toBeVisible();
  await expect(manifest.getByText('6 cleared · 1 flagged · 1 pending')).toBeVisible();
});

test('ledger: a Solid MFE composed by the same rules into the same slots', async ({ page }) => {
  await page.getByText('Station Ledger').click();
  // meridian-ledger is Solid (ADR-130); the rules and slots are the ones every
  // React and Angular MFE here uses — the console never learns the difference.
  const ledger = page.locator('[data-smt-capability="TariffLedger"]');
  const receivables = page.locator('[data-smt-capability="ReceivablesSummary"]');
  await expect(ledger.getByText('Tariff Ledger')).toBeVisible({ timeout: 30_000 });
  await expect(receivables.getByText('Receivables')).toBeVisible({ timeout: 30_000 });
  // Live StellarLedger charges through the MFE's own BFF, grouped by account.
  await expect(ledger.locator('section', { hasText: 'Vulcan Bulk Haulage' }).getByText('CR 17,150.00 outstanding')).toBeVisible({ timeout: 15_000 });
  await expect(receivables.getByText('CR 25,650.00')).toBeVisible();
  await expect(receivables.getByText('Lagrange Coffee')).toBeVisible();
  // Solid state survives in place: the status filter narrows the rows.
  await ledger.getByLabel('Status').selectOption('DISPUTED');
  await expect(ledger.getByText('CHG-90303')).toBeVisible();
  await expect(ledger.getByText('CHG-90301')).toHaveCount(0);
});

test('operators: a Qwik MFE composed by the same rules into the same slots', async ({ page }) => {
  await page.getByText('Fleets, capacity, who is alongside').click();
  // meridian-operators is Qwik (ADR-132), built by Vite and composed through
  // the same container contract — the fourth web framework in one console.
  const directory = page.locator('[data-smt-capability="OperatorDirectory"]');
  const fleets = page.locator('[data-smt-capability="OperatorFleet"]');
  await expect(directory.getByText('Operator Directory')).toBeVisible({ timeout: 30_000 });
  // Live Harbormaster vessels and dockings through the MFE's own BFF: each
  // vessel with its latest docking, a later docking replacing a departure.
  const vulcan = directory.locator('section[data-operator="Vulcan Bulk Haulage"]');
  await expect(vulcan.getByText('DOCKED · b5')).toBeVisible({ timeout: 15_000 });
  await expect(vulcan.getByText('1,730 t registered')).toBeVisible();
  await expect(fleets.getByText('8 vessels · 2,610 t · 4 alongside')).toBeVisible();
  // A Qwik event through qwikloader, in the shell's page: the filter narrows.
  await directory.getByLabel('Operator').selectOption('Quickstep Couriers');
  await expect(directory.locator('section[data-operator]')).toHaveCount(1);
  await expect(directory.getByText('Nightjar')).toBeVisible();
  // Switching domains unmounts it from the slot; opening it again remounts it.
  await page.getByText('Station Ledger').click();
  await expect(directory).toHaveCount(0, { timeout: 30_000 });
  await page.getByText('Fleets, capacity, who is alongside').click();
  await expect(directory.locator('section[data-operator]')).toHaveCount(4, { timeout: 30_000 });
});

test('crew: roster joins StationOS identity with ledger payroll', async ({ page }) => {
  await page.getByText('Crew Services').click();
  await expect(page.getByText('Crew Roster')).toBeVisible({ timeout: 30_000 });
  await expect(page.getByText('Imani Okafor')).toBeVisible({ timeout: 15_000 });
  await expect(page.getByText('Pay Exceptions')).toBeVisible();
});

test('crew: PayStatus is the Rust build, beside the React roster', async ({ page }) => {
  await page.getByText('Crew Services').click();
  // control-plane.yaml places PayStatus `from: meridian-crew-services-wasm`
  // (ADR-103): the status rail is WebAssembly, mounted through the same
  // Module Federation adaptor as the React roster in main.
  const card = page.locator('[data-capability="PayStatus"][data-rendered-by="rust-wasm"]');
  await expect(card).toBeVisible({ timeout: 30_000 });
  // Live rows from the BFF, fetched through the Rust build's own query capability.
  await expect(card.locator('[data-state="ready"]')).toBeVisible({ timeout: 15_000 });
  await expect(card.getByText('HELD').first()).toBeVisible();
  await expect(card.getByText('₢', { exact: false }).first()).toBeVisible();
  await expect(page.getByText('Imani Okafor')).toBeVisible();
});

test('concourse: three conventions on one screen', async ({ page }) => {
  await page.getByText('Concourse', { exact: true }).click();
  await expect(page.getByText('Concourse Directory')).toBeVisible({ timeout: 30_000 });
  await expect(page.getByText('Red Dust Noodle Bar')).toBeVisible({ timeout: 15_000 });
  await expect(page.getByRole('heading', { name: /Inbound supplies/ })).toBeVisible();
});

test('life support: single-source contrast case', async ({ page }) => {
  await page.getByText('Life Support').click();
  await expect(page.getByText('Life Support Telemetry')).toBeVisible({ timeout: 30_000 });
  await expect(page.getByText('CRITICAL').first()).toBeVisible({ timeout: 15_000 });
});
