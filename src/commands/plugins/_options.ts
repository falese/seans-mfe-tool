/**
 * The store options every plugins:* command shares, read from the running
 * CLI's oclif config (ADR-131).
 */

import type { StoreOptions } from '../../plugins/user-plugins';

export interface CliConfigLike {
  dataDir: string;
  name: string;
  pjson: { oclif?: { scope?: unknown; plugins?: unknown } };
}

export function storeOptionsFor(config: CliConfigLike): StoreOptions {
  const oclif = config.pjson.oclif ?? {};
  const scope = typeof oclif.scope === 'string' && oclif.scope.length > 0
    ? (oclif.scope.startsWith('@') ? oclif.scope : `@${oclif.scope}`)
    : undefined;
  const corePlugins = Array.isArray(oclif.plugins)
    ? oclif.plugins.filter((p): p is string => typeof p === 'string')
    : [];
  return { dataDir: config.dataDir, cliName: config.name, scope, corePlugins };
}
