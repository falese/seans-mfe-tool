[**seans-mfe-tool API reference**](../../../README.md)

***

[seans-mfe-tool API reference](../../../README.md) / [runtime/src](../README.md) / DaemonWebSocketClient

# Interface: DaemonWebSocketClient

Defined in: [packages/runtime/src/graphql-ws-client.ts:14](https://github.com/falese/seans-mfe-tool/blob/main/packages/runtime/src/graphql-ws-client.ts#L14)

Platform-facing interface used in BaseMFEDependencies.
Keeps the abstract base class decoupled from the concrete implementation.

## Properties

### connected

> `readonly` **connected**: `boolean`

Defined in: [packages/runtime/src/graphql-ws-client.ts:16](https://github.com/falese/seans-mfe-tool/blob/main/packages/runtime/src/graphql-ws-client.ts#L16)

True when the underlying socket is open and ready to send frames.

## Methods

### mutation()

> **mutation**(`query`, `variables`, `timeoutMs?`): `Promise`\<`boolean`\>

Defined in: [packages/runtime/src/graphql-ws-client.ts:28](https://github.com/falese/seans-mfe-tool/blob/main/packages/runtime/src/graphql-ws-client.ts#L28)

Execute a GraphQL mutation over the existing WS connection using the
graphql-transport-ws subscribe/next/complete protocol.

#### Parameters

##### query

`string`

Full GraphQL mutation string

##### variables

`Record`\<`string`, `unknown`\>

Variables map

##### timeoutMs?

`number`

Abort after this many ms (default 4 000, matches DaemonService.forwardTimeoutMs)

#### Returns

`Promise`\<`boolean`\>

Resolves with the Boolean result of the mutation

#### Throws

Error on timeout or GraphQL-level errors

***

### onStateKey()?

> `optional` **onStateKey**(`listener`): () => `void`

Defined in: [packages/runtime/src/graphql-ws-client.ts:40](https://github.com/falese/seans-mfe-tool/blob/main/packages/runtime/src/graphql-ws-client.ts#L40)

Listen for control-plane state keys delivered down this connection
(ADR-132 §3). Optional: only a host's per-slot channel delivers keys; a
client with no receiving half simply never calls the listener. Returns an
unsubscribe function.

#### Parameters

##### listener

[`StateKeyListener`](../type-aliases/StateKeyListener.md)

#### Returns

> (): `void`

##### Returns

`void`
