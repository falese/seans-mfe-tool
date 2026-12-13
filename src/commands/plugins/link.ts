/**
 * plugins:link — use a plugin straight from a local directory (ADR-131).
 *
 * Nothing is copied or installed: the CLI loads the plugin from `root` on
 * every run, so a rebuild there is picked up at once. Install the plugin's
 * own dependencies and build it there first.
 */

import { Args } from '@oclif/core';
import { BaseCommand } from '../../oclif/BaseCommand';
import { linkPlugin, type LinkedPlugin } from '../../plugins/user-plugins';
import { storeOptionsFor } from './_options';

export default class PluginsLink extends BaseCommand<LinkedPlugin> {
  static description = 'Link a plugin from a local directory, for developing it. Its dependencies and build are yours to run there';

  static args = {
    path: Args.string({ description: 'The plugin\'s directory (the one holding its package.json)', required: true }),
  };

  static examples = ['$ seans-mfe-tool plugins:link ./examples/plugin-skeleton'];

  static flags = { ...BaseCommand.baseFlags };

  protected async runCommand(): Promise<LinkedPlugin> {
    const { args } = await this.parse(PluginsLink);
    const linked = await linkPlugin(args.path, storeOptionsFor(this.config));
    this.log(`Linked ${linked.name} → ${linked.root}`);
    return linked;
  }
}
