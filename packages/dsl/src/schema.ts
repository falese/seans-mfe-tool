/**
 * The manifest language — everything an `mfe-manifest.yaml` is allowed to say.
 *
 * Zod schemas here are the single source of truth twice over: they validate the
 * manifest at parse time, and the TypeScript types are inferred from them, so a
 * field cannot exist in the types without existing in the validator. The
 * committed JSON Schema is generated from these too (ADR-065).
 *
 * WHY THIS IS THE CENTRE OF THE PLATFORM: the manifest is the only input to
 * code generation (ADR-043). A capability, its lifecycle hooks, its data
 * sources, its slots and its framework all come from here, and the generator
 * branches on nothing else. That is what makes a generated MFE reproducible —
 * regenerate from the same manifest and you get the same bytes, which is
 * exactly what `check:mfe-drift` asserts across 21 examples.
 *
 * It also means a field added here reaches every generated MFE. `framework` and
 * `bundler` are deliberately open strings rather than enums (ADR-036): an
 * unknown value warns on stderr instead of failing, so shipping a new framework
 * plugin does not require a schema change here.
 */

import { z } from 'zod';
import {
  SLOT_ID_SEGMENT,
  PLATFORM_WRAPPER_METHODS,
  classifyMeshEntry,
  isStateKeyPattern,
} from '@seans-mfe/contracts';

// =============================================================================
// Enums and Constants
// =============================================================================

/** MFE type enumeration */
export const MFETypeSchema = z.enum([
  'tool', 'agent', 'feature', 'service', 'remote', 'shell', 'bff'
]);
export type MFEType = z.infer<typeof MFETypeSchema>;

/** Supported implementation languages */
export const LanguageSchema = z.enum([
  'javascript', 'typescript',   // JS/TS ecosystem (Module Federation, Node.js)
  'python',                      // Flask / FastAPI MFEs
  'go',                          // net/http MFEs
  'rust',                        // Tokio / axum MFEs
  'java'                         // Spring Boot MFEs
]);
export type Language = z.infer<typeof LanguageSchema>;

/** Known built-in frameworks — used for validation warnings, not hard errors (ADR-036, #181). */
export const KNOWN_FRAMEWORKS = ['react', 'angular', 'solid'] as const;

/** Known built-in bundlers — used for validation warnings, not hard errors (ADR-036, #181). */
export const KNOWN_BUNDLERS = ['rspack', 'webpack'] as const;

/** UI framework — open string so third-party plugins can register new values (ADR-036, #181). */
export const FrameworkSchema = z.string().min(1);
export type Framework = z.infer<typeof FrameworkSchema>;

/** Bundler — open string so third-party plugins can register new values (ADR-036, #181). */
export const BundlerSchema = z.string().min(1);
export type Bundler = z.infer<typeof BundlerSchema>;

// ---------------------------------------------------------------------------
// Secondary build targets (ADR-095)
// ---------------------------------------------------------------------------

/**
 * Known built-in secondary targets — warnings, not hard errors, exactly as
 * KNOWN_FRAMEWORKS/KNOWN_BUNDLERS are (ADR-036, #181). A target generator
 * shipped outside this repo must not require a schema change here.
 */
export const KNOWN_TARGETS = ['swift', 'rust'] as const;

/**
 * A Swift identifier: a letter or underscore, then letters/digits/underscores.
 * The module name becomes `Sources/<moduleName>/` and the Swift `module` name,
 * so a kebab-case MFE name cannot be passed through unchanged — codegen derives
 * a PascalCase default, and an explicit override has to be legal Swift.
 */
const SWIFT_IDENTIFIER = /^[A-Za-z_][A-Za-z0-9_]*$/;

/**
 * The Swift native target (ADR-095, ADR-096).
 *
 * Deliberately tiny: everything here is either unavailable to codegen (an
 * Apple bundle id) or a toolchain pin. Capability set, module identity and
 * lifecycle all come from the manifest proper — a secondary target declares
 * how to BUILD, never what the MFE IS.
 */
export const SwiftTargetSchema = z.object({
  moduleName: z
    .string()
    .min(1)
    .regex(SWIFT_IDENTIFIER, 'moduleName must be a Swift identifier (letters, digits, underscore; not leading-digit)')
    .optional()
    .describe('Swift module name. Omitted ⇒ derived as PascalCase(manifest.name).'),
  bundleId: z
    .string()
    .min(1)
    .optional()
    .describe('Apple bundle identifier. Omitted ⇒ derived from owner and name.'),
  deploymentTarget: z
    .string()
    .min(1)
    .default('17.0')
    .describe('Minimum iOS deployment target for the generated Package.swift.'),
  swiftToolsVersion: z
    .string()
    .min(1)
    .default('5.9')
    .describe('swift-tools-version pin for the generated Package.swift.'),
  capabilities: z
    .array(z.string().min(1))
    .optional()
    .describe(
      'Domain capabilities this target implements. Omitted ⇒ all of them. ' +
        'Lets a target carry a subset — a dense table may be web-only, a compact card mobile-only.',
    ),
});
export type SwiftTarget = z.infer<typeof SwiftTargetSchema>;

/**
 * A Cargo package name: a letter, then letters, digits, `-` or `_`. Cargo
 * derives the library name by replacing `-` with `_`, so kebab-case MFE names
 * pass through unchanged; a leading digit is not legal.
 */
const CARGO_PACKAGE_NAME = /^[A-Za-z][A-Za-z0-9_-]*$/;

/**
 * The Rust native target (ADR-095, ADR-099).
 *
 * Same principle as the Swift block: a secondary target declares how to BUILD,
 * never what the MFE IS. Capability set, identity and lifecycle come from the
 * manifest proper.
 */
export const RustTargetSchema = z.object({
  crateName: z
    .string()
    .min(1)
    .regex(CARGO_PACKAGE_NAME, 'crateName must be a Cargo package name (a letter, then letters, digits, - or _)')
    .optional()
    .describe('Cargo package name. Omitted ⇒ the manifest name.'),
  edition: z
    .enum(['2021', '2024'])
    .default('2021')
    .describe('Rust edition for the generated Cargo.toml.'),
  capabilities: z
    .array(z.string().min(1))
    .optional()
    .describe(
      'Domain capabilities this target implements. Omitted ⇒ all of them. ' +
        'Same subset semantics as targets.swift.capabilities.',
    ),
  wasm: z
    .boolean()
    .default(false)
    .describe(
      'Also build the crate for the browser: a rust/web crate compiled to WebAssembly and served as a ' +
        'Module Federation remote the shell mounts like any other (ADR-100).',
    ),
});
export type RustTarget = z.infer<typeof RustTargetSchema>;

/**
 * The web target — the Module Federation remote.
 *
 * Carries the same two values the top-level `framework`/`bundler` scalars do.
 * Those scalars remain the shorthand and are what all 21 example manifests
 * use; this is the spelling that lets a manifest name every build it produces
 * in ONE list rather than privileging the web one structurally (ADR-095 §6).
 */
export const WebTargetSchema = z.object({
  framework: FrameworkSchema.optional()
    .describe('UI framework for the web build. Same values as the top-level `framework`.'),
  bundler: BundlerSchema.optional()
    .describe('Bundler for the web build. Same values as the top-level `bundler`.'),
});
export type WebTarget = z.infer<typeof WebTargetSchema>;

/**
 * Every build this manifest produces.
 *
 * `web` is the Module Federation remote; any other key is a build produced
 * beside it from the same capabilities. `swift` and `rust` are the other keys
 * the platform ships a generator for today, which is NOT the same as the only
 * keys that may appear.
 *
 * `.catchall()` is load-bearing. A plain `z.object` strips unknown keys, so
 * before it a manifest declaring `targets.kotlin` warned on stderr from the raw
 * parse and then lost the key entirely in the validated path every command
 * uses — the exact opposite of the open-world policy this is supposed to
 * follow (ADR-036 §181, ADR-095 §2). The known keys keep their own schemas;
 * everything else is preserved as-is for whichever generator claims it.
 */
export const TargetsSchema = z
  .object({
    web: WebTargetSchema.optional()
      .describe('The Module Federation remote. Equivalent to the top-level framework/bundler pair.'),
    swift: SwiftTargetSchema.optional()
      .describe('Emit a Swift Package alongside the web build (ADR-095, ADR-096).'),
    rust: RustTargetSchema.optional()
      .describe('Emit a Cargo crate alongside the web build (ADR-095, ADR-099).'),
  })
  .catchall(z.record(z.string(), z.unknown()));
export type Targets = z.infer<typeof TargetsSchema>;

// =============================================================================
// Declared hosts (ADR-107)
// =============================================================================

/**
 * A control-plane namespace: letters, digits, `-` and `_`, starting with a
 * letter. The single definition — `control-plane.yaml`'s `namespace` (ADR-083
 * §1) and a manifest's `hosts[].id` must agree, because the second names the
 * first.
 */
export const NAMESPACE_PATTERN = /^[A-Za-z][A-Za-z0-9_-]*$/;

/**
 * One shell this MFE declares it works in, named by that project's
 * control-plane `namespace` (ADR-107 §1).
 *
 * An object rather than a bare string so a host's own access-management block
 * can be added beside `id` without a second spelling (§3). Strict until then:
 * an `auth:` written today would otherwise be stripped and read as configured.
 */
export const HostSchema = z
  .object({
    id: z
      .string()
      .regex(NAMESPACE_PATTERN, 'host id must be a control-plane namespace: a letter, then letters, digits, - or _')
      .describe('The host project\'s control-plane namespace, as declared in its control-plane.yaml.'),
  })
  .strict();
export type Host = z.infer<typeof HostSchema>;

/** The hosts an MFE may be composed into — non-empty, no repeats (ADR-107 §2). */
export const HostsSchema = z
  .array(HostSchema)
  .min(1, 'hosts must name at least one host — an empty list composes nowhere')
  .superRefine((hosts, ctx) => {
    const seen = new Set<string>();
    hosts.forEach((host, index) => {
      if (seen.has(host.id)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: `host "${host.id}" is declared more than once`,
          path: [index, 'id'],
        });
      }
      seen.add(host.id);
    });
  });
export type Hosts = z.infer<typeof HostsSchema>;

/** Capability type discrimination */
export const CapabilityTypeSchema = z.enum(['platform', 'domain']);
export type CapabilityType = z.infer<typeof CapabilityTypeSchema>;

/**
 * Platform capabilities that all MFEs must implement. Single-sourced in
 * `@seans-mfe/contracts` (ADR-080) — this list previously omitted
 * `updateControlPlaneState`, which the runtime had already shipped.
 */
export { PLATFORM_CAPABILITIES } from '@seans-mfe/contracts';
export type { PlatformCapability } from '@seans-mfe/contracts';

// =============================================================================
// Input/Output Schemas
// =============================================================================

/** Input parameter definition */
export const DSLInputSchema = z.object({
  name: z.string(),
  type: z.string(),  // DSL type string (e.g., 'string!', 'array<User!>!')
  description: z.string().optional().describe('Human-readable summary shown in describe output.'),
  default: z.unknown().optional(),
  values: z.array(z.string()).optional(),  // For enum types
  formats: z.array(z.string()).optional()  // For file types
});
export type DSLInput = z.infer<typeof DSLInputSchema>;

/** Output definition */
export const DSLOutputSchema = z.object({
  name: z.string(),
  type: z.string(),
  description: z.string().optional()
});
export type DSLOutput = z.infer<typeof DSLOutputSchema>;

// =============================================================================
// Lifecycle Schemas
// =============================================================================

/**
 * Platform wrapper methods forbidden as handler references — a hook naming one
 * would re-enter the orchestrator it runs inside. Derived from the canonical
 * capability set in `@seans-mfe/contracts` (ADR-080), so a new capability is
 * forbidden here the moment it is defined there.
 */
export { PLATFORM_WRAPPER_METHODS };

/** One error type's classification and retry policy (ADR-030). */
export const ErrorTypeHandlingSchema = z.object({
  type: z.enum(['network', 'validation', 'business', 'security', 'system', 'timeout', 'unknown']),
  pattern: z.string().min(1).optional(),
  retryable: z.boolean(),
  maxRetries: z.number().int().min(0).optional(),
  backoff: z.enum(['exponential', 'linear', 'constant']).optional(),
  baseDelay: z.number().int().min(0).optional(),
  maxDelay: z.number().int().min(0).optional(),
  jitter: z.boolean().optional(),
  onRetry: z.string().min(1).optional(),
  fallbackHandler: z.string().min(1).optional(),
  userFacing: z.boolean().optional(),
  message: z.string().optional()
});
export type ErrorTypeHandling = z.infer<typeof ErrorTypeHandlingSchema>;

export const ErrorHandlingSchema = z.object({
  types: z.array(ErrorTypeHandlingSchema)
});
export type ErrorHandling = z.infer<typeof ErrorHandlingSchema>;

export const LifecycleHookSchema = z.object({
  handler: z.union([z.string(), z.array(z.string())]),
  // ADR-040: declarative module specifier for the handler implementation.
  // Accepts a relative path ("./handlers/foo.ts"), a module ("@org/pkg"), or
  // module+named-export ("@org/pkg#exportName"). Codegen emits a static import
  // and wires the function into deps.customHandlers; BaseMFE.invokeHandler
  // already picks it up via its existing DI branch.
  source: z.string().min(1).optional(),
  description: z.string().optional(),
  mandatory: z.boolean().optional(),
  contained: z.boolean().optional(),
  // ADR-029: fail (or skip, or warn past) a handler that runs longer than
  // `timeout` ms. Omitted means no timer at all — not a default one.
  timeout: z.number().int().positive().optional(),
  onTimeout: z.enum(['error', 'warn', 'skip']).optional(),
  // ADR-030: classify a handler's failure and retry it. Typed platform errors
  // classify themselves; `pattern` classifies anything else by message. A
  // failure is retried only when it is retryable AND its type has an entry
  // here with `maxRetries` — so declaring nothing retries nothing.
  errorHandling: ErrorHandlingSchema.optional()
}).refine(
  (hook) => {
    const forbidden = PLATFORM_WRAPPER_METHODS;
    if (typeof hook.handler === 'string') {
      return !forbidden.includes(hook.handler);
    }
    if (Array.isArray(hook.handler)) {
      return hook.handler.every(h => !forbidden.includes(h));
    }
    return true;
  },
  {
    message: `Handler must not reference platform wrapper methods (${PLATFORM_WRAPPER_METHODS.join(', ')})`,
    path: ['handler']
  }
);
export type LifecycleHook = z.infer<typeof LifecycleHookSchema>;

/** Lifecycle hook entry (name → config) */
export const LifecycleHookEntrySchema = z.record(z.string(), LifecycleHookSchema);
export type LifecycleHookEntry = z.infer<typeof LifecycleHookEntrySchema>;

/** Lifecycle configuration for a capability */
export const LifecycleSchema = z.object({
  before: z.array(LifecycleHookEntrySchema).optional(),
  main: z.array(LifecycleHookEntrySchema).optional(),
  after: z.array(LifecycleHookEntrySchema).optional(),
  error: z.array(LifecycleHookEntrySchema).optional()
});
export type Lifecycle = z.infer<typeof LifecycleSchema>;

// =============================================================================
// Capability Schemas
// =============================================================================

/** Capability configuration */
export const CapabilityConfigSchema = z.object({
  type: CapabilityTypeSchema,
  description: z.string().optional(),
  handler: z.string().optional(),
  inputs: z.array(DSLInputSchema).optional(),
  outputs: z.array(DSLOutputSchema).optional(),
  lifecycle: LifecycleSchema.optional(),
  authorization: z.string().optional()  // Deferred - ADR-007
});
export type CapabilityConfig = z.infer<typeof CapabilityConfigSchema>;

/**
 * A capability name becomes a directory under src/features and a class name.
 * Held to an identifier-like grammar so it cannot carry a path or code: a
 * manifest may be written by a model (coder:compile, the decomposition flow).
 */
const CAPABILITY_NAME = /^[A-Za-z][A-Za-z0-9_-]*$/;

/**
 * The MFE's name becomes a package name, an image name and a registry key.
 * One path segment, starting with a letter or digit.
 */
const MFE_NAME = /^[A-Za-z0-9][A-Za-z0-9._-]*$/;

/** Capability entry (name → config) */
export const CapabilityEntrySchema = z.record(
  z.string().regex(CAPABILITY_NAME, 'a capability name is a letter, then letters, digits, - or _'),
  CapabilityConfigSchema,
);
export type CapabilityEntry = z.infer<typeof CapabilityEntrySchema>;

// =============================================================================
// Data Layer Schemas (GraphQL BFF - ADR-012)
// =============================================================================

/** OpenAPI handler configuration */
export const OpenAPIHandlerSchema = z.object({
  source: z.string(),
  operationHeaders: z.record(z.string(), z.string()).optional()
});
export type OpenAPIHandler = z.infer<typeof OpenAPIHandlerSchema>;

/** Mesh source configuration */
export const DataSourceSchema = z.object({
  name: z.string(),
  handler: z.object({
    openapi: OpenAPIHandlerSchema
  }),
  transforms: z.array(z.record(z.string(), z.unknown())).optional()
});
export type DataSource = z.infer<typeof DataSourceSchema>;

/**
 * Mesh transform — open record, rejected only when the name is a Mesh *plugin*
 * put in the wrong section. Classification is single-sourced in
 * `@seans-mfe/contracts` (ADR-092); an unknown name passes, and a name Mesh
 * ships in both positions (`mock`, `snapshot`) is never reported as misplaced.
 */
export const DataTransformSchema = z.record(z.string(), z.unknown()).superRefine((val, ctx) => {
  for (const name of Object.keys(val)) {
    if (classifyMeshEntry(name) === 'plugin') {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: `"${name}" is a plugin, not a transform. Move it to the plugins section.`,
        path: [name]
      });
    }
  }
});
export type DataTransform = z.infer<typeof DataTransformSchema>;

/** Mesh plugin - flexible schema with validation */
export const DataPluginSchema = z.record(z.string(), z.unknown()).superRefine((val, ctx) => {
  for (const name of Object.keys(val)) {
    if (classifyMeshEntry(name) === 'transform') {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: `"${name}" is a transform, not a plugin. Move it to the transforms section.`,
        path: [name]
      });
    }
  }
});
export type DataPlugin = z.infer<typeof DataPluginSchema>;

/** Serve configuration */
export const DataServeSchema = z.object({
  endpoint: z.string(),
  playground: z.boolean()
});
export type DataServe = z.infer<typeof DataServeSchema>;

/** Data lineage tracking */
export const DataLineageSchema = z.object({
  openapi: z.string().optional(),
  service: z.string().optional(),
  version: z.string().optional()
});
export type DataLineage = z.infer<typeof DataLineageSchema>;

/** Data section configuration (maps to GraphQL Mesh) */
/** Demo-mode mock switch (ADR-052): opt-in per-request live/mock switching. */
export const MockSwitchSchema = z.object({
  enabled: z.boolean().default(false)
});

/**
 * A named BFF query and the control-plane state keys that make it stale
 * (ADR-132 §1). The query document stays in feature code; the manifest names
 * the dependency, so the runtime knows what to re-run when a key arrives.
 */
export const QuerySpecSchema = z
  .object({
    /** The name feature code passes to `query()`; an identifier, unique per manifest. */
    name: z
      .string()
      .regex(/^[A-Za-z][A-Za-z0-9_]*$/, 'query name must start with a letter and contain only letters, digits and _'),
    /**
     * State keys that make this query stale: exact keys, or a prefix ending in
     * one `.*` segment (`halcyon.alert.*`). Grammar single-sourced in
     * `@seans-mfe/contracts` (state-key-grammar).
     */
    refetchOn: z
      .array(
        z.string().refine(isStateKeyPattern, {
          message: 'refetchOn entries are dot-separated state keys, optionally ending in one ".*" segment',
        })
      )
      .min(1, 'refetchOn needs at least one state key'),
  })
  .strict();
export type QuerySpec = z.infer<typeof QuerySpecSchema>;

/** `data.queries` — names unique within the manifest. */
export const QueriesSchema = z.array(QuerySpecSchema).superRefine((queries, ctx) => {
  const seen = new Set<string>();
  queries.forEach((q, i) => {
    if (seen.has(q.name)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: `duplicate query name "${q.name}"`,
        path: [i, 'name'],
      });
    }
    seen.add(q.name);
  });
});

export const DataConfigSchema = z.object({
  sources: z.array(DataSourceSchema),
  transforms: z.array(DataTransformSchema).optional(),
  plugins: z.array(DataPluginSchema).optional(),
  serve: DataServeSchema.optional(),
  mockSwitch: MockSwitchSchema.optional(),
  /** Named queries and the state keys that refetch them (ADR-132). */
  queries: QueriesSchema.optional(),
  generatedFrom: z.array(DataLineageSchema).optional()
});
export type DataConfig = z.infer<typeof DataConfigSchema>;

// =============================================================================
// Performance & Observability Schemas (ADR-027)
// =============================================================================

/** Caching configuration */
export const CachingConfigSchema = z.object({
  enabled: z.boolean().default(true),
  ttl: z.number().default(300000), // 5 minutes
  strategies: z
    .array(
      z.object({
        type: z.string(),
        field: z.string(),
        ttl: z.number(),
      })
    )
    .optional(),
});
export type CachingConfig = z.infer<typeof CachingConfigSchema>;

/** Prometheus observability configuration */
export const PrometheusConfigSchema = z.object({
  enabled: z.boolean().default(true),
  port: z.number().default(9090),
  endpoint: z.string().default('/metrics'),
});
export type PrometheusConfig = z.infer<typeof PrometheusConfigSchema>;

/** OpenTelemetry observability configuration */
export const OpenTelemetryConfigSchema = z.object({
  enabled: z.boolean().default(false),
  serviceName: z.string().optional(),
  sampling: z
    .object({
      probability: z.number().min(0).max(1).default(0.1),
    })
    .optional(),
  exporters: z
    .array(
      z.object({
        type: z.string(),
        endpoint: z.string(),
      })
    )
    .optional(),
});
export type OpenTelemetryConfig = z.infer<typeof OpenTelemetryConfigSchema>;

/** Observability configuration */
export const ObservabilityConfigSchema = z.object({
  prometheus: PrometheusConfigSchema.optional(),
  opentelemetry: OpenTelemetryConfigSchema.optional(),
});
export type ObservabilityConfig = z.infer<typeof ObservabilityConfigSchema>;

/** Rate limiting configuration */
export const RateLimitConfigSchema = z.object({
  enabled: z.boolean().default(false),
  config: z
    .array(
      z.object({
        type: z.string(), // Query, Mutation
        field: z.string(), // Field name or "*"
        max: z.number(), // Max requests
        ttl: z.number(), // Time window (ms)
        identifyContext: z.string().optional(), // Context field for per-user limits
      })
    )
    .optional(),
});
export type RateLimitConfig = z.infer<typeof RateLimitConfigSchema>;

/** Filter schema configuration */
export const FilterSchemaConfigSchema = z.object({
  enabled: z.boolean().default(false),
  filters: z.array(z.string()).optional(),
});
export type FilterSchemaConfig = z.infer<typeof FilterSchemaConfigSchema>;

/** Performance configuration */
export const PerformanceConfigSchema = z.object({
  caching: CachingConfigSchema.optional(),
  observability: ObservabilityConfigSchema.optional(),
  rateLimit: RateLimitConfigSchema.optional(),
  filterSchema: FilterSchemaConfigSchema.optional(),
});
export type PerformanceConfig = z.infer<typeof PerformanceConfigSchema>;

/** Custom transform configuration (resolvers composition) */
export const CustomTransformSchema = z.string(); // YAML string for resolver composition
export type CustomTransform = z.infer<typeof CustomTransformSchema>;

// =============================================================================
// Dependencies Schemas
// =============================================================================

/**
 * Dependencies section.
 *
 * Closed (#373): a plain `z.object` strips an unknown key, so
 * `dependencies.devDependencies` validated clean and was silently dropped —
 * while the JSON Schema generated from this source (ADR-065) rejects it. A
 * strict object makes the two agree and tells the author where the key goes.
 */
export const DependenciesSchema = z.strictObject(
  {
    runtime: z.record(z.string(), z.string()).optional(),
    'design-system': z.record(z.string(), z.string()).optional(),
    mfes: z.record(z.string(), z.string()).optional()
  },
  {
    error: (issue) =>
      issue.code === 'unrecognized_keys'
        ? `Unknown dependencies section(s): ${issue.keys.join(', ')}. ` +
          'Allowed: runtime, design-system, mfes. Dev-only dependencies belong in package.json.'
        : undefined
  }
);
export type Dependencies = z.infer<typeof DependenciesSchema>;

// =============================================================================
// Provided Slots (ADR-066 / ADR-067)
// =============================================================================

/**
 * A slot id segment is either a `{param}` placeholder (keyed/repeated slots —
 * the ADR-066 domain-key rule) or a literal containing at least one letter.
 * Purely numeric segments are rejected: a number describes a position, and
 * addresses must be assigned names, never measured ordinals (ADR-066).
 * The grammar is single-sourced in @seans-mfe/contracts (ADR-069); the
 * runtime matcher compiles from the same definition.
 */

/** One slot an MFE declares it will provide at runtime (ADR-067). */
export const ProvidedSlotSchema = z.object({
  id: z.string().min(1, 'Slot id is required').superRefine((id, ctx) => {
    if (id.includes('/')) {
      ctx.addIssue({
        code: 'custom',
        message: `Slot id "${id}" must not contain "/" — path composition is host-owned (ADR-068); declare the local name only`,
      });
      return;
    }
    for (const segment of id.split('.')) {
      if (!SLOT_ID_SEGMENT.test(segment)) {
        ctx.addIssue({
          code: 'custom',
          message:
            `Slot id "${id}" segment "${segment}" is invalid: each dot-separated segment must be an assigned name ` +
            `(contain a letter) or a {param} placeholder — positional/numeric addresses are not part of the contract (ADR-066)`,
        });
      }
    }
  }),
  description: z.string().optional(),
});
export type ProvidedSlot = z.infer<typeof ProvidedSlotSchema>;

/** The manifest's slot contract: unique, assigned slot ids (ADR-067). */
export const ProvidesSlotsSchema = z.array(ProvidedSlotSchema).superRefine((slots, ctx) => {
  const seen = new Set<string>();
  for (const slot of slots) {
    if (seen.has(slot.id)) {
      ctx.addIssue({
        code: 'custom',
        message: `Duplicate slot id "${slot.id}" — each declared slot must have a unique assigned name (ADR-066)`,
      });
    }
    seen.add(slot.id);
  }
});
export type ProvidesSlots = z.infer<typeof ProvidesSlotsSchema>;

// =============================================================================
// Main DSL Schema
// =============================================================================

/** Complete MFE DSL manifest */
export const DSLManifestSchema = z.object({
  // Core identity (required)
  name: z.string().min(1, 'Name is required')
    .regex(MFE_NAME, 'name must start with a letter or digit and use only letters, digits, ".", "_" or "-"')
    .describe('Unique MFE identifier. Used as the registry key and as the generated class/module name. kebab-case.'),
  version: z.string().regex(/^\d+\.\d+\.\d+/, 'Version must be semver (e.g., 1.0.0)')
    .describe('Manifest version. Bump on any breaking change to capability inputs or outputs.'),
  type: MFETypeSchema.describe('Architectural role of this MFE.'),
  language: LanguageSchema.describe('Implementation language. Only javascript/typescript generate code today.'),

  // UI framework + bundler (omit ⇒ react + rspack for back-compat).
  // Drives codegen template variant selection in UnifiedGenerator.
  framework: FrameworkSchema.optional()
    .describe('UI framework. Open string — an unknown value warns rather than failing (ADR-036). Omitted defaults to react.'),
  bundler: BundlerSchema.optional()
    .describe('Build tool. Open string, same policy as framework. Omitted defaults to rspack.'),

  // Secondary build targets — a SECOND artifact from this same manifest
  // (ADR-095). `framework`/`bundler` above describe the primary web build;
  // this describes anything built beside it. Must be declared here: the
  // manifest object is non-strict, so an undeclared key is stripped silently.
  targets: TargetsSchema.optional()
    .describe('Secondary build targets built from this same manifest, e.g. a Swift Package or a Cargo crate (ADR-095).'),

  // The shells this MFE may be composed into (ADR-107). Optional to the
  // parser so every loader still reads an older manifest; required by
  // mfe:validate (`hosts-declared`) and by compose (`undeclared-host`).
  hosts: HostsSchema.optional()
    .describe('The host projects this MFE works in, each named by its control-plane namespace. Required by mfe:validate and compose (ADR-107).'),

  // Optional identity
  description: z.string().optional(),
  owner: z.string().optional().describe('Team or individual responsible. Used for impact analysis (ADR-008).'),
  tags: z.array(z.string()).optional().describe('Arbitrary labels for registry search and impact analysis.'),
  category: z.string().optional().describe('Domain grouping for discovery and the marketplace.'),
  
  // Endpoints (required for runtime, generated for new projects)
  endpoint: z.string().url().optional()
    .describe('Base URL this MFE is served from. Also sets the generated dev-server port and the BFF origin.'),
  remoteEntry: z.string().url().optional().describe('Module Federation remote entry URL.'),
  discovery: z.string().url().optional().describe('URL of the MFE\'s .well-known manifest, for discovery.'),
  
  // Core sections
  capabilities: z.array(CapabilityEntrySchema)
    .describe('The domain and platform capabilities this MFE implements. Drives feature-file generation.'),
  dependencies: DependenciesSchema.optional()
    .describe('Runtime, design-system and federated-MFE dependencies. Versions flow into the generated package.json.'),
  data: DataConfigSchema.optional()
    .describe('GraphQL Mesh configuration. Its presence is what makes the generator emit a BFF.'),

  // Slot contract: the named regions this MFE registers at runtime via
  // provideSlot (ADR-058). Declared here so codegen emits the registration
  // and registry rules validate placement targets at design time (ADR-067).
  providesSlots: ProvidesSlotsSchema.optional()
    .describe('Named regions this MFE registers at runtime for others to fill (ADR-058, ADR-067).'),
  
  // Performance & observability config (ADR-027)
  performance: PerformanceConfigSchema.optional()
    .describe('Caching, observability and rate-limiting config. Mesh plugins and transforms are derived from it (ADR-027).'),
  transforms: z.array(CustomTransformSchema).optional()
    .describe('Top-level Mesh transform names. Both the config-key and package spellings resolve (ADR-092).'),
  
  // Future sections (deferred)
  authorization: z.unknown().optional()
    .describe('Reserved. Deferred by ADR-007; accepted and ignored.')
});
export type DSLManifest = z.infer<typeof DSLManifestSchema>;

// =============================================================================
// Partial Schemas (for scaffolding)
// =============================================================================

/** Partial manifest for scaffolding (relaxed validation) */
export const PartialDSLManifestSchema = DSLManifestSchema.partial().extend({
  name: z.string().min(1),  // Name always required
});
export type PartialDSLManifest = z.infer<typeof PartialDSLManifestSchema>;

// =============================================================================
// Validation Result Types
// =============================================================================

/** Validation error */
export interface ValidationError {
  path: string;
  message: string;
  code?: string;
}

/** Validation result */
export interface ValidationResult {
  valid: boolean;
  errors: ValidationError[];
  manifest?: DSLManifest;
}

// =============================================================================
// Generation Types (not Zod - plain TS)
// =============================================================================

/** File to generate */
export interface GeneratedFile {
  path: string;
  content: string;
  overwrite: boolean;
}

/** Generation result */
export interface GenerationResult {
  files: GeneratedFile[];
  skipped: string[];
  errors: string[];
}

/** Capability scaffold request */
export interface CapabilityScaffold {
  name: string;
  config: CapabilityConfig;
  basePath: string;
}

// =============================================================================
// Command Options Types
// =============================================================================

/** remote:init command options */
export interface RemoteInitOptions {
  port?: number;
  template?: string;
  skipInstall?: boolean;
  force?: boolean;
}

/** remote:generate command options */
export interface RemoteGenerateOptions {
  dryRun?: boolean;
  force?: boolean;
  capability?: string;  // Generate specific capability only
}
