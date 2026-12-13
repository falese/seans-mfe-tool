[**seans-mfe-tool API reference**](../../../../README.md)

***

[seans-mfe-tool API reference](../../../../README.md) / [runtime/src/react](../README.md) / MfeQueryState

# Interface: MfeQueryState\<T\>

Defined in: [packages/runtime/src/use-mfe-query.ts:27](https://github.com/falese/seans-mfe-tool/blob/main/packages/runtime/src/use-mfe-query.ts#L27)

## Type Parameters

### T

`T`

## Properties

### data

> **data**: `T` \| `undefined`

Defined in: [packages/runtime/src/use-mfe-query.ts:29](https://github.com/falese/seans-mfe-tool/blob/main/packages/runtime/src/use-mfe-query.ts#L29)

The latest result's data; undefined until the first result.

***

### error

> **error**: `Error` \| `undefined`

Defined in: [packages/runtime/src/use-mfe-query.ts:35](https://github.com/falese/seans-mfe-tool/blob/main/packages/runtime/src/use-mfe-query.ts#L35)

Set when the first fetch threw; a later result clears it.

***

### errors

> **errors**: `unknown`[] \| `undefined`

Defined in: [packages/runtime/src/use-mfe-query.ts:31](https://github.com/falese/seans-mfe-tool/blob/main/packages/runtime/src/use-mfe-query.ts#L31)

GraphQL errors carried by the latest result, if any.

***

### loading

> **loading**: `boolean`

Defined in: [packages/runtime/src/use-mfe-query.ts:33](https://github.com/falese/seans-mfe-tool/blob/main/packages/runtime/src/use-mfe-query.ts#L33)

True until the first result or failure.
