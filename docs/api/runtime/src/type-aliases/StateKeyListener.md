[**seans-mfe-tool API reference**](../../../README.md)

***

[seans-mfe-tool API reference](../../../README.md) / [runtime/src](../README.md) / StateKeyListener

# Type Alias: StateKeyListener()

> **StateKeyListener** = (`stateKey`, `stateData`) => `void`

Defined in: [packages/runtime/src/graphql-ws-client.ts:44](https://github.com/falese/seans-mfe-tool/blob/main/packages/runtime/src/graphql-ws-client.ts#L44)

Receives a control-plane state key and the data it was sent with (ADR-132).

## Parameters

### stateKey

`string`

### stateData

`Record`\<`string`, `unknown`\>

## Returns

`void`
