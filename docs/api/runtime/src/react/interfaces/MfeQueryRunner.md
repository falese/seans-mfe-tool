[**seans-mfe-tool API reference**](../../../../README.md)

***

[seans-mfe-tool API reference](../../../../README.md) / [runtime/src/react](../README.md) / MfeQueryRunner

# Interface: MfeQueryRunner

Defined in: [packages/runtime/src/use-mfe-query.ts:17](https://github.com/falese/seans-mfe-tool/blob/main/packages/runtime/src/use-mfe-query.ts#L17)

The slice of BaseMFE this hook uses.

## Methods

### onQueryResult()

> **onQueryResult**(`name`, `listener`): () => `void`

Defined in: [packages/runtime/src/use-mfe-query.ts:24](https://github.com/falese/seans-mfe-tool/blob/main/packages/runtime/src/use-mfe-query.ts#L24)

#### Parameters

##### name

`string`

##### listener

(`result`) => `void`

#### Returns

> (): `void`

##### Returns

`void`

***

### query()

> **query**(`context`): `Promise`\<\{ `data`: `unknown`; `errors?`: `unknown`[]; \}\>

Defined in: [packages/runtime/src/use-mfe-query.ts:18](https://github.com/falese/seans-mfe-tool/blob/main/packages/runtime/src/use-mfe-query.ts#L18)

#### Parameters

##### context

###### capability?

`string`

###### inputs?

`Record`\<`string`, `unknown`\>

###### requestId

`string`

###### timestamp

`Date`

#### Returns

`Promise`\<\{ `data`: `unknown`; `errors?`: `unknown`[]; \}\>
