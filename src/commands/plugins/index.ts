/**
 * plugins — list the plugins a person has installed or linked (ADR-131).
 */

import { BaseCommand } from '../../oclif/BaseCommand';
import { listPlugins, type ListedPlugin } from '../../plugins/user-plugins';
import { storeOptionsFor } from './_options';

interface PluginsListResult {
  plugins: ListedPlugin[];
}

export default class PluginsIndex extends BaseCommand<PluginsListResult> {
  static description = 'List the plugins installed or linked into seans-mfe-tool';

  static examples = ['$ seans-mfe-tool plugins', '$ seans-mfe-tool plugins --json'];

  static flags = { ...BaseCommand.baseFlags };

  protected async runCommand(): Promise<PluginsListResult> {
    await this.parse(PluginsIndex);
    const plugins = await listPlugins(storeOptionsFor(this.config));
    if (plugins.length === 0) {
      this.log('No plugins installed. Add one with: seans-mfe-tool plugins:install <package>');
    }
    for (const p of plugins) {
      const version = p.version ? ` ${p.version}` : '';
      const where = p.type === 'link' ? ` (link) ${p.root}` : p.tag && p.tag !== 'latest' ? ` (${p.tag})` : '';
      this.log(`${p.name}${version}${where}`);
    }
    return { plugins };
  }
}
