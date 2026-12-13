[**seans-mfe-tool API reference**](../../../README.md)

***

[seans-mfe-tool API reference](../../../README.md) / [codegen/src](../README.md) / responseCacheIf

# Function: responseCacheIf()

> **responseCacheIf**(`headers`): `string` \| `null`

Defined in: [packages/codegen/src/render-model.ts:91](https://github.com/falese/seans-mfe-tool/blob/main/packages/codegen/src/render-model.ts#L91)

The responseCache plugin's `if:` — a JS expression Mesh evaluates against
the request context (`new Function('context', ...)`). False skips the cache.
A request carrying any of `headers` is neither read from nor written to it:
`x-smt-query` marks a declared query (ADR-133), `x-bff-mode` a mock-switch
override (ADR-052). Headers are read as WHATWG `Headers` or as the plain
object mesh-context.js puts on the context; ADR-052's old `headers?.get?.()`
read only the first, so it never fired. Null when nothing bypasses.

## Parameters

### headers

readonly `string`[]

## Returns

`string` \| `null`
