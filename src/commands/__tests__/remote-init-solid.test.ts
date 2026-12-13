/**
 * remote:init --framework solid (ADR-130).
 *
 * Against a real temporary directory rather than a mocked fs: the property
 * worth holding is what lands in mfe-manifest.yaml, and a mock only records
 * what we asked it to write.
 */

import * as fs from 'fs-extra';
import * as os from 'os';
import * as path from 'path';
import * as yaml from 'js-yaml';
import { remoteInitCommand } from '../remote/init';

describe('remote:init --framework solid', () => {
  let cwd: string;

  beforeEach(async () => {
    cwd = await fs.mkdtemp(path.join(os.tmpdir(), 'solid-init-'));
    jest.spyOn(process, 'cwd').mockReturnValue(cwd);
    jest.spyOn(console, 'log').mockImplementation(() => undefined);
  });

  afterEach(async () => {
    jest.restoreAllMocks();
    await fs.remove(cwd);
  });

  it('writes a Solid manifest on port 3201 with no React or MUI in it', async () => {
    const result = await remoteInitCommand('my-solid', { framework: 'solid', hosts: ['demo'] });

    expect(result.port).toBe(3201);
    const manifest = yaml.load(
      await fs.readFile(path.join(cwd, 'my-solid', 'mfe-manifest.yaml'), 'utf8'),
    ) as Record<string, any>;
    expect(manifest.framework).toBe('solid');
    expect(manifest.bundler).toBe('rspack');
    expect(manifest.endpoint).toBe('http://localhost:3201');
    expect(Object.keys(manifest.dependencies.runtime)).toEqual(['solid-js']);
    expect(manifest.dependencies['design-system']).toBeUndefined();
  });

  it('creates the src/features and public directories', async () => {
    await remoteInitCommand('my-solid', { framework: 'solid' });
    for (const dir of ['src', 'src/features', 'public']) {
      expect(await fs.pathExists(path.join(cwd, 'my-solid', dir))).toBe(true);
    }
  });
});
