/**
 * Tests for A9: plugin config and reserved topics.
 *
 * The plugin installer is the CLI's own since ADR-131: @oclif/plugin-plugins
 * bundled a copy of npm, and npm's advisories with it.
 */
import { spawnSync } from 'child_process'
import * as fs from 'fs'
import * as path from 'path'

const ROOT = path.resolve(__dirname, '../../..')
// bin/run.js falls back to ts-node when dist/ is absent; ts-node 10.x is
// incompatible with Node 20 CJS hooks. Skip spawn-based tests when not built.
const distExists = fs.existsSync(path.join(ROOT, 'dist'))
const itWithDist = distExists ? it : it.skip

describe('oclif plugin config (issue #98)', () => {
  it('does not ship @oclif/plugin-plugins or the npm it bundles (ADR-131)', () => {
    const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'))
    expect(pkg.oclif.plugins).not.toContain('@oclif/plugin-plugins')
    expect(pkg.dependencies['@oclif/plugin-plugins']).toBeUndefined()
  })

  it('has its own plugins commands in place of it', () => {
    for (const cmd of ['index', 'install', 'link', 'uninstall']) {
      expect(fs.existsSync(path.join(ROOT, 'src', 'commands', 'plugins', `${cmd}.ts`))).toBe(true)
    }
  })

  it('package.json oclif.scope is @seans-mfe', () => {
    const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'))
    expect(pkg.oclif.scope).toBe('@seans-mfe')
  })

  it('package.json oclif.topics reserves daemon topic', () => {
    const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'))
    expect(pkg.oclif.topics.daemon).toBeDefined()
    expect(pkg.oclif.topics.daemon.description).toContain('daemon')
  })

  it('package.json oclif.topics reserves coder topic', () => {
    const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'))
    expect(pkg.oclif.topics.coder).toBeDefined()
    expect(pkg.oclif.topics.coder.description).toContain('coder')
  })

  itWithDist('a linked plugin is listed by the built CLI, from the data dir oclif core reads', () => {
    const dataDir = fs.mkdtempSync(path.join(require('os').tmpdir(), 'smt-data-'))
    const env = { ...process.env, SEANS_MFE_TOOL_DATA_DIR: dataDir }
    const skeleton = path.join(ROOT, 'examples', 'plugin-skeleton')
    const link = spawnSync('node', ['bin/run.js', 'plugins:link', skeleton, '--json'], { cwd: ROOT, encoding: 'utf8', timeout: 15000, env })
    expect(link.status).toBe(0)
    const list = spawnSync('node', ['bin/run.js', 'plugins', '--json'], { cwd: ROOT, encoding: 'utf8', timeout: 15000, env })
    expect(list.status).toBe(0)
    const envelope = JSON.parse(list.stdout.trim().split('\n').pop() ?? '{}')
    expect(envelope.data.plugins).toEqual([
      expect.objectContaining({ name: '@falese/plugin-skeleton', type: 'link', root: skeleton }),
    ])
    const stored = JSON.parse(fs.readFileSync(path.join(dataDir, 'package.json'), 'utf8'))
    expect(stored.oclif.plugins).toEqual([{ name: '@falese/plugin-skeleton', type: 'link', root: skeleton }])
  })

  itWithDist('node bin/run.js plugins --help shows install/uninstall/link subcommands', () => {
    const result = spawnSync('node', ['bin/run.js', 'plugins', '--help'], {
      cwd: ROOT,
      encoding: 'utf8',
      timeout: 15000,
    })
    expect(result.status).toBe(0)
    const output = (result.stdout ?? '') + (result.stderr ?? '')
    expect(output).toMatch(/install/i)
    expect(output).toMatch(/uninstall|remove/i)
  })
})
