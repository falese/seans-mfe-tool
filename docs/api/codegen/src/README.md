[**seans-mfe-tool API reference**](../../README.md)

***

[seans-mfe-tool API reference](../../README.md) / codegen/src

# codegen/src

## Interfaces

- [CodegenVariant](interfaces/CodegenVariant.md)
- [DeclaredSlotIdSource](interfaces/DeclaredSlotIdSource.md)
- [DriftEntry](interfaces/DriftEntry.md)
- [DriftResult](interfaces/DriftResult.md)
- [FeatureFileNames](interfaces/FeatureFileNames.md)
- [FileContributor](interfaces/FileContributor.md)
- [FileSpec](interfaces/FileSpec.md)
- [FrameworkVariant](interfaces/FrameworkVariant.md)
- [GenerateAllFilesResult](interfaces/GenerateAllFilesResult.md)
- [GeneratedFile](interfaces/GeneratedFile.md)
- [GeneratorDiagnostic](interfaces/GeneratorDiagnostic.md)
- [GenPlanContext](interfaces/GenPlanContext.md)
- [MfeValidationInput](interfaces/MfeValidationInput.md)
- [MfeValidationResult](interfaces/MfeValidationResult.md)
- [MigrationHit](interfaces/MigrationHit.md)
- [PackageDependencyDiffEntry](interfaces/PackageDependencyDiffEntry.md)
- [PlanIO](interfaces/PlanIO.md)
- [PlannedFile](interfaces/PlannedFile.md)
- [PlatformMigration](interfaces/PlatformMigration.md)
- [RenderCapability](interfaces/RenderCapability.md)
- [RenderHandlerSource](interfaces/RenderHandlerSource.md)
- [RenderLifecycleHook](interfaces/RenderLifecycleHook.md)
- [ResolvedPlan](interfaces/ResolvedPlan.md)
- [ResolvePlanOptions](interfaces/ResolvePlanOptions.md)
- [SharedEntry](interfaces/SharedEntry.md)
- [SourceLike](interfaces/SourceLike.md)
- [UnresolvableHookHandler](interfaces/UnresolvableHookHandler.md)
- [ValidationIssue](interfaces/ValidationIssue.md)
- [ValidationResult](interfaces/ValidationResult.md)

## Type Aliases

- [DriftReason](type-aliases/DriftReason.md)
- [PackageDependencySection](type-aliases/PackageDependencySection.md)
- [PlanContext](type-aliases/PlanContext.md)
- [TemplateRootName](type-aliases/TemplateRootName.md)
- [ValidationRule](type-aliases/ValidationRule.md)
- [ValidationSeverity](type-aliases/ValidationSeverity.md)

## Variables

- [angularWebpack](variables/angularWebpack.md)
- [BUILTIN\_VARIANTS](variables/BUILTIN_VARIANTS.md)
- [DEFAULT\_MESH\_PLUGINS](variables/DEFAULT_MESH_PLUGINS.md)
- [DEFAULT\_MESH\_TRANSFORMS](variables/DEFAULT_MESH_TRANSFORMS.md)
- [DEPENDENCY\_VERSIONS](variables/DEPENDENCY_VERSIONS.md)
- [FILE\_MOCK\_SPEC](variables/FILE_MOCK_SPEC.md)
- [PLATFORM\_MIGRATIONS](variables/PLATFORM_MIGRATIONS.md)
- [PLATFORM\_SPECS](variables/PLATFORM_SPECS.md)
- [PUBLIC\_SPECS](variables/PUBLIC_SPECS.md)
- [reactRspack](variables/reactRspack.md)
- [solidRspack](variables/solidRspack.md)

## Functions

- [capabilityImplemented](functions/capabilityImplemented.md)
- [compareVersions](functions/compareVersions.md)
- [contributorSpecs](functions/contributorSpecs.md)
- [deriveBuiltinVariant](functions/deriveBuiltinVariant.md)
- [diffGeneratedOwned](functions/diffGeneratedOwned.md)
- [diffPackageDependencies](functions/diffPackageDependencies.md)
- [escapeCapabilityName](functions/escapeCapabilityName.md)
- [extractManifestVars](functions/extractManifestVars.md)
- [featureSpecs](functions/featureSpecs.md)
- [fileContributors](functions/fileContributors.md)
- [findMigrationHits](functions/findMigrationHits.md)
- [findOrphanedGeneratedFiles](functions/findOrphanedGeneratedFiles.md)
- [findUnresolvableLifecycleHooks](functions/findUnresolvableLifecycleHooks.md)
- [findVariant](functions/findVariant.md)
- [frameworkSharedSingletons](functions/frameworkSharedSingletons.md)
- [generateAllFiles](functions/generateAllFiles.md)
- [isError](functions/isError.md)
- [mergeTemplateRoots](functions/mergeTemplateRoots.md)
- [packageNameOf](functions/packageNameOf.md)
- [parseFederationSharedEntries](functions/parseFederationSharedEntries.md)
- [parseHandlerSource](functions/parseHandlerSource.md)
- [registerFileContributor](functions/registerFileContributor.md)
- [registerVariant](functions/registerVariant.md)
- [renderJsonDependencyLines](functions/renderJsonDependencyLines.md)
- [renderSharedEntries](functions/renderSharedEntries.md)
- [renderTemplate](functions/renderTemplate.md)
- [resolveClientDependencies](functions/resolveClientDependencies.md)
- [resolveDesignSystemDeps](functions/resolveDesignSystemDeps.md)
- [resolveFilePlan](functions/resolveFilePlan.md)
- [resolveFrameworkName](functions/resolveFrameworkName.md)
- [resolveFrameworkSharedDeps](functions/resolveFrameworkSharedDeps.md)
- [resolveNeededMeshPluginsAndTransforms](functions/resolveNeededMeshPluginsAndTransforms.md)
- [resolveReactSharedDeps](functions/resolveReactSharedDeps.md)
- [resolveRuntimeExtraDeps](functions/resolveRuntimeExtraDeps.md)
- [resolveWebTarget](functions/resolveWebTarget.md)
- [responseCacheIf](functions/responseCacheIf.md)
- [severityFor](functions/severityFor.md)
- [slotSpecs](functions/slotSpecs.md)
- [snakeCase](functions/snakeCase.md)
- [toDeclaredSlotIdUnion](functions/toDeclaredSlotIdUnion.md)
- [unregisterFileContributor](functions/unregisterFileContributor.md)
- [unregisterVariant](functions/unregisterVariant.md)
- [validateManifestConfiguration](functions/validateManifestConfiguration.md)
- [validateManifestPlugins](functions/validateManifestPlugins.md)
- [validateManifestTransforms](functions/validateManifestTransforms.md)
- [validateMfeConsistency](functions/validateMfeConsistency.md)
- [writeGeneratedFiles](functions/writeGeneratedFiles.md)

## References

### rustCrateName

Re-exports [rustCrateName](../../dsl/src/functions/rustCrateName.md)

***

### rustWasmScope

Re-exports [rustWasmScope](../../dsl/src/functions/rustWasmScope.md)
