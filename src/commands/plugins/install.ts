/**
 * plugins:install — add a plugin from the npm registry (ADR-131).
 *
 * Runs the user's own npm in the CLI's data directory and records the plugin
 * where oclif core loads it from at startup.
 */

import { Args } from '@oclif/core';
import { BaseCommand } from '../../oclif/BaseCommand';
import { installPlugin, type InstalledPlugin } from '../../plugins/user-plugins';
import { storeOptionsFor } from './_options';

export default class PluginsInstall extends BaseCommand<InstalledPlugin> {
  static description =
    'Install a plugin from the npm registry. A bare name resolves to the @seans-mfe scope (hello → @seans-mfe/plugin-hello) when that package exists. Installing runs the package\'s npm install scripts, as any npm install does';

  static aliases = ['plugins:add'];

  static args = {
    plugin: Args.string({ description: 'Package name, optionally with @version or @tag', required: true }),
  };

  static examples = [
    '$ seans-mfe-tool plugins:install @falese/coder-plugin',
    '$ seans-mfe-tool plugins:install @seans-mfe/framework-vue@1.2.0',
    '$ seans-mfe-tool plugins:install hello',
  ];

  static flags = { ...BaseCommand.baseFlags };

  protected async runCommand(): Promise<InstalledPlugin> {
    const { args } = await this.parse(PluginsInstall);
    const installed = await installPlugin(args.plugin, storeOptionsFor(this.config));
    this.log(`Installed ${installed.name}${installed.version ? ` ${installed.version}` : ''}`);
    return installed;
  }
}
