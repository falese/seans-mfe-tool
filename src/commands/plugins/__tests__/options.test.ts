/**
 * What the plugins:* commands take from the running CLI's config (ADR-131).
 */

import { storeOptionsFor } from '../_options';

describe('storeOptionsFor', () => {
  it('reads the data dir, name, scope and shipped plugins from the oclif config', () => {
    const options = storeOptionsFor({
      dataDir: '/data',
      name: 'seans-mfe-tool',
      pjson: { oclif: { scope: '@seans-mfe', plugins: ['@oclif/plugin-help', '@seans-mfe/plugin-bff'] } },
    });
    expect(options).toEqual({
      dataDir: '/data',
      cliName: 'seans-mfe-tool',
      scope: '@seans-mfe',
      corePlugins: ['@oclif/plugin-help', '@seans-mfe/plugin-bff'],
    });
  });

  it('accepts a scope written without its @, and no scope at all', () => {
    expect(storeOptionsFor({ dataDir: '/d', name: 'x', pjson: { oclif: { scope: 'acme' } } }).scope).toBe('@acme');
    expect(storeOptionsFor({ dataDir: '/d', name: 'x', pjson: {} }).scope).toBeUndefined();
  });
});
