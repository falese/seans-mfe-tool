/**
 * plugins:uninstall — remove an installed plugin, or unlink a linked one (ADR-131).
 */

import { Args } from '@oclif/core';
import { BaseCommand } from '../../oclif/BaseCommand';
import { uninstallPlugin } from '../../plugins/user-plugins';
import { storeOptionsFor } from './_options';

interface PluginsUninstallResult {
  name: string;
  type: 'user' | 'link';
}

export default class PluginsUninstall extends BaseCommand<PluginsUninstallResult> {
  static description = 'Uninstall a plugin, or unlink a linked one';

  static aliases = ['plugins:remove', 'plugins:unlink'];

  static args = {
    plugin: Args.string({ description: 'The plugin\'s name, the bare name it was installed as, or a linked plugin\'s directory', required: true }),
  };

  static examples = ['$ seans-mfe-tool plugins:uninstall @falese/coder-plugin', '$ seans-mfe-tool plugins:unlink ./examples/plugin-skeleton'];

  static flags = { ...BaseCommand.baseFlags };

  protected async runCommand(): Promise<PluginsUninstallResult> {
    const { args } = await this.parse(PluginsUninstall);
    const removed = await uninstallPlugin(args.plugin, storeOptionsFor(this.config));
    this.log(`${removed.type === 'link' ? 'Unlinked' : 'Uninstalled'} ${removed.name}`);
    return removed;
  }
}
