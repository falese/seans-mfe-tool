[**seans-mfe-tool API reference**](../../../README.md)

***

[seans-mfe-tool API reference](../../../README.md) / [codegen/src](../README.md) / renderSharedEntries

# Function: renderSharedEntries()

> **renderSharedEntries**(`deps`, `indent`): `string`

Defined in: [packages/codegen/src/dependencies.ts:246](https://github.com/falese/seans-mfe-tool/blob/main/packages/codegen/src/dependencies.ts#L246)

Render module-federation `shared` entries (no trailing comma).

A subpath key (`solid-js/web`) also gets a `version`, read from its
package's own package.json when the config is evaluated. Federation takes a
shared module's version from the nearest package.json, and a subpath's —
`solid-js/web/package.json` — has none, so without this the share cannot be
version-matched and rspack warns on every build (ADR-130).

## Parameters

### deps

`Record`\<`string`, `string`\>

### indent

`string`

## Returns

`string`
