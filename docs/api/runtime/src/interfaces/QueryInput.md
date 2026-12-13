[**seans-mfe-tool API reference**](../../../README.md)

***

[seans-mfe-tool API reference](../../../README.md) / [runtime/src](../README.md) / QueryInput

# Interface: QueryInput

Defined in: [packages/runtime/src/context.ts:151](https://github.com/falese/seans-mfe-tool/blob/main/packages/runtime/src/context.ts#L151)

Shape of context.inputs expected by the query capability.
Pass via ContextFactory.create({ inputs: { document, variables } })
or ContextFactory.cloneForCapability(ctx, 'query', { document, variables }).

## Properties

### bffUrl?

> `optional` **bffUrl**: `string`

Defined in: [packages/runtime/src/context.ts:170](https://github.com/falese/seans-mfe-tool/blob/main/packages/runtime/src/context.ts#L170)

Caller-supplied BFF URL override — takes priority over all manifest/env defaults.
Use this when the shell knows the remote's absolute BFF endpoint
(e.g. 'http://localhost:3001/graphql') but the MFE's manifest has only a
relative serve.endpoint path. Omit when the manifest's `endpoint` field provides
the full origin already.

***

### document

> **document**: `string`

Defined in: [packages/runtime/src/context.ts:153](https://github.com/falese/seans-mfe-tool/blob/main/packages/runtime/src/context.ts#L153)

GraphQL document string

***

### name?

> `optional` **name**: `string`

Defined in: [packages/runtime/src/context.ts:162](https://github.com/falese/seans-mfe-tool/blob/main/packages/runtime/src/context.ts#L162)

A query declared in the manifest's `data.queries` (ADR-132). Named, the
runtime remembers it for refetch on its `refetchOn` keys, and marks its
fetch so the BFF does not cache it (ADR-133). An undeclared name is a
validation error.

***

### variables?

> `optional` **variables**: `Record`\<`string`, `unknown`\>

Defined in: [packages/runtime/src/context.ts:155](https://github.com/falese/seans-mfe-tool/blob/main/packages/runtime/src/context.ts#L155)

GraphQL variables
