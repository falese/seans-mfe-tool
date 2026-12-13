/**
 * The package layering is one-way, and this test is what makes that true.
 *
 * `packages/` is a flat list of siblings, so nothing about the filesystem says
 * which package may depend on which. The direction is real architecture —
 * `@seans-mfe/contracts` is zero-dependency by invariant (ADR-061, ADR-080),
 * which is precisely what lets the DSL (zod), the runtime (staged into
 * generated MFEs) and codegen (build-time) all depend on it without pulling
 * each other in. A convenience import in the wrong direction would take that
 * away quietly, and nothing would go red.
 *
 * A directory grouping would have documented the layering; only a test
 * enforces it (ADR-077 §2: `enforcement: code`, never `convention`).
 *
 * WHY THIS PARSES INSTEAD OF GREPPING: a naive search for
 * `from '@seans-mfe/...'` reports three violations that do not exist —
 * contracts→runtime, dsl→codegen, codegen→runtime — because it matches
 * package names inside doc comments and inside test fixtures that assert on
 * import statements as string input (see codegen's platform-migrations tests).
 * Reading real ImportDeclaration nodes is the difference between a gate and a
 * false alarm.
 */

import * as fs from 'fs';
import * as path from 'path';
import * as ts from 'typescript';

const PACKAGES_DIR = path.resolve(__dirname, '..', '..', 'packages');

/**
 * Who each package is allowed to import. A package absent from a list is
 * forbidden, so adding an edge is a deliberate edit here — which is the point.
 *
 * Prototype-free because it is indexed by a directory name read off disk. On an
 * object literal, `'toString' in ALLOWED` answers true through the prototype
 * chain, so a `packages/toString/src` would satisfy the allow-list-entry guard
 * without declaring any edges, and `ALLOWED[pkg]` would then hand back a
 * function where a string array belongs.
 */
const ALLOWED: Readonly<Record<string, readonly string[]>> = Object.assign(Object.create(null), {
  contracts: [],
  // The Sentinel kernel imports no first-party package by invariant (ADR-089 §2,
  // PDR-010): the host plugs in through ports, and the kernel holds nothing
  // `@seans-mfe/*` so a later extraction to its own repo is mechanical. An empty
  // list is the enforcement of that, the same way `contracts: []` is for ADR-061.
  sentinel: [],
  dsl: ['contracts'],
  runtime: ['contracts', 'dsl'],
  codegen: ['contracts', 'dsl'],
  'oclif-base': ['contracts'],
  // The `codegen` edge is registerCodegen() (ADR-097): the plugin declares
  // which CodegenVariant is its own, rather than that pairing living only in a
  // lookup table keyed by a matching string.
  'framework-react': ['contracts', 'codegen'],
  'framework-angular': ['contracts', 'codegen'],
  'framework-solid': ['contracts', 'codegen'],
  'framework-qwik': ['contracts', 'codegen'],
  // The Swift target plugin. Like the other two it is a BaseFrameworkPlugin on
  // `contracts`; unlike them it also contributes codegen (ADR-097), which is
  // the `codegen` edge. Ships no commands, so no `oclif-base`.
  'framework-swift': ['contracts', 'dsl', 'codegen'],
  // The Rust target plugin (ADR-099): same shape as Swift, minus `dsl` — its
  // codegen reads the plan context, never the manifest types.
  'framework-rust': ['contracts', 'codegen'],
  'plugin-bff': ['contracts', 'codegen', 'oclif-base'],

  'plugin-api': ['contracts', 'oclif-base'],
  'plugin-adr': ['contracts', 'oclif-base'],
  // The `decompose` edge is the decomposition-edit prompt adaptor, whose edit
  // schema is the proposal model's own (ADR-118 §3).
  'plugin-coder': ['contracts', 'dsl', 'oclif-base', 'decompose'],
  // The proposal model (ADR-118 §1): derivation validates through the DSL.
  decompose: ['contracts', 'dsl'],
  // Flows as data (ADR-119): the engine knows no command and no host; checks come in.
  flow: ['contracts'],
  // The decomposition workspace, a library (ADR-116, ADR-118 §4). It reads and
  // edits proposals through the model; it ships no commands and names no model
  // provider, so no `oclif-base` and no `plugin-coder`.
  workspace: ['contracts', 'decompose'],
});

/** First-party scopes. `@seans-mfe-tool/runtime` is the runtime's published name. */
const FIRST_PARTY = /^@(?:seans-mfe|seans-mfe-tool|falese)\/([a-z-]+)/;

/** Package name as it appears on disk, from an import specifier. */
function resolvePackage(specifier: string): string | undefined {
  const m = FIRST_PARTY.exec(specifier);
  if (!m) return undefined;
  // @seans-mfe/plugin-bff and @seans-mfe/bff-plugin both live at packages/plugin-bff.
  return m[1];
}

function sourceFiles(dir: string): string[] {
  const out: string[] = [];
  const walk = (d: string): void => {
    for (const entry of fs.readdirSync(d, { withFileTypes: true })) {
      const p = path.join(d, entry.name);
      if (entry.isDirectory()) {
        // Tests legitimately import across packages, and fixtures contain
        // import statements as data. Neither is a production edge.
        if (entry.name !== '__tests__' && entry.name !== 'dist' && entry.name !== 'node_modules') {
          walk(p);
        }
      } else if (/\.tsx?$/.test(entry.name) && !/\.(test|spec)\.tsx?$/.test(entry.name)) {
        out.push(p);
      }
    }
  };
  walk(dir);
  return out;
}

/** Real module specifiers, from the AST — not from a regex over the text. */
function importedPackages(file: string): string[] {
  const text = fs.readFileSync(file, 'utf8');
  const sf = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true);
  const found: string[] = [];
  const visit = (node: ts.Node): void => {
    if (
      (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) &&
      node.moduleSpecifier &&
      ts.isStringLiteral(node.moduleSpecifier)
    ) {
      const pkg = resolvePackage(node.moduleSpecifier.text);
      if (pkg) found.push(pkg);
    }
    ts.forEachChild(node, visit);
  };
  visit(sf);
  return found;
}

/** True when `specifier`, imported from `file`, resolves into the CLI tree (`<repo>/src`). */
function reachesCliTree(file: string, specifier: string): boolean {
  if (/(^|\/)src\/commands\//.test(specifier)) return true;
  if (!specifier.startsWith('.')) return false;
  const resolved = path.resolve(path.dirname(file), specifier);
  return resolved.startsWith(path.join(path.resolve(PACKAGES_DIR, '..', 'src'), path.sep));
}

const packagesOnDisk = fs
  .readdirSync(PACKAGES_DIR, { withFileTypes: true })
  .filter((e) => e.isDirectory() && fs.existsSync(path.join(PACKAGES_DIR, e.name, 'src')))
  .map((e) => e.name)
  .sort();

describe('package import direction', () => {
  it('has an allow-list entry for every package with sources', () => {
    // A new package must declare its edges rather than inherit "anything goes".
    expect(packagesOnDisk.filter((p) => !(p in ALLOWED))).toEqual([]);
  });

  describe.each(packagesOnDisk.filter((p) => p in ALLOWED))('%s', (pkg) => {
    const allowed = ALLOWED[pkg];

    it(`imports only: ${allowed.length ? allowed.join(', ') : '(nothing first-party)'}`, () => {
      const violations: string[] = [];
      for (const file of sourceFiles(path.join(PACKAGES_DIR, pkg, 'src'))) {
        for (const dep of importedPackages(file)) {
          if (dep === pkg) continue; // self-reference via published name
          if (!allowed.includes(dep)) {
            violations.push(`${path.relative(PACKAGES_DIR, file)} -> ${dep}`);
          }
        }
      }
      expect(violations).toEqual([]);
    });
  });

  it('does not accept a package name inherited from Object.prototype', () => {
    // `ALLOWED` is indexed by a directory name read off disk, which is the
    // same "index a table with untrusted text" shape that produced two
    // defects in codegen (see packages/codegen/src/__tests__/prototype-keys.test.ts).
    // On an object literal, `'toString' in ALLOWED` is true through the
    // prototype chain, so a `packages/toString/src` would satisfy the
    // allow-list-entry guard above without ever declaring its edges — the one
    // thing that guard exists to prevent.
    for (const inherited of ['toString', 'constructor', 'valueOf', 'hasOwnProperty']) {
      expect(inherited in ALLOWED).toBe(false);
      expect(ALLOWED[inherited]).toBeUndefined();
    }
  });

  it('contracts depends on no first-party package (ADR-061, ADR-080)', () => {
    // Called out separately because it is the invariant the whole layering
    // rests on: contracts is the one package everything else may reach.
    expect(ALLOWED.contracts).toEqual([]);
    const edges = sourceFiles(path.join(PACKAGES_DIR, 'contracts', 'src')).flatMap((f) =>
      importedPackages(f).filter((d) => d !== 'contracts'),
    );
    expect(edges).toEqual([]);
  });

  it('recognises a relative import that reaches into the CLI tree, wherever under src/', () => {
    // The check below used to match only `src/commands/`, while ADR-118 §6 says
    // nothing in packages/ may import src/ at all (#454). A fixture, so the rule
    // is proved on a path no package takes today.
    const file = path.join(PACKAGES_DIR, 'decompose', 'src', 'files.ts');
    expect(reachesCliTree(file, '../../../src/decompose/source/analyze')).toBe(true);
    expect(reachesCliTree(file, '../../../src/commands/decompose/capture')).toBe(true);
    expect(reachesCliTree(file, './model')).toBe(false);
    expect(reachesCliTree(file, '../../flow/src/status')).toBe(false);
    expect(reachesCliTree(file, '@seans-mfe/flow')).toBe(false);
  });

  it('no package imports the CLI tree (ADR-118 §6)', () => {
    const offenders: string[] = [];
    for (const pkg of packagesOnDisk) {
      for (const file of sourceFiles(path.join(PACKAGES_DIR, pkg, 'src'))) {
        const text = fs.readFileSync(file, 'utf8');
        const sf = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true);
        sf.forEachChild((node) => {
          if (
            (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) &&
            node.moduleSpecifier &&
            ts.isStringLiteral(node.moduleSpecifier) &&
            reachesCliTree(file, node.moduleSpecifier.text)
          ) {
            offenders.push(`${path.relative(PACKAGES_DIR, file)} -> ${node.moduleSpecifier.text}`);
          }
        });
      }
    }
    expect(offenders).toEqual([]);
  });

  it('has no cycles', () => {
    const seen = new Set<string>();
    const stack = new Set<string>();
    const cycles: string[] = [];
    const visit = (pkg: string, trail: string[]): void => {
      if (stack.has(pkg)) {
        cycles.push([...trail, pkg].join(' -> '));
        return;
      }
      if (seen.has(pkg)) return;
      seen.add(pkg);
      stack.add(pkg);
      for (const dep of ALLOWED[pkg] ?? []) visit(dep, [...trail, pkg]);
      stack.delete(pkg);
    };
    for (const pkg of Object.keys(ALLOWED)) visit(pkg, []);
    expect(cycles).toEqual([]);
  });
});
