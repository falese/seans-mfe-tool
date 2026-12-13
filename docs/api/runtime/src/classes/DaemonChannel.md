[**seans-mfe-tool API reference**](../../../README.md)

***

[seans-mfe-tool API reference](../../../README.md) / [runtime/src](../README.md) / DaemonChannel

# Class: DaemonChannel

Defined in: [packages/runtime/src/daemon-channel.ts:32](https://github.com/falese/seans-mfe-tool/blob/main/packages/runtime/src/daemon-channel.ts#L32)

Platform-facing interface used in BaseMFEDependencies.
Keeps the abstract base class decoupled from the concrete implementation.

## Implements

- [`DaemonWebSocketClient`](../interfaces/DaemonWebSocketClient.md)

## Constructors

### Constructor

> **new DaemonChannel**(`transport`, `channelId`, `isConnected`, `parent?`): `DaemonChannel`

Defined in: [packages/runtime/src/daemon-channel.ts:38](https://github.com/falese/seans-mfe-tool/blob/main/packages/runtime/src/daemon-channel.ts#L38)

#### Parameters

##### transport

[`ChannelTransport`](../interfaces/ChannelTransport.md)

##### channelId

`string`

##### isConnected

() => `boolean`

##### parent?

`DaemonChannel`

#### Returns

`DaemonChannel`

## Accessors

### connected

#### Get Signature

> **get** **connected**(): `boolean`

Defined in: [packages/runtime/src/daemon-channel.ts:46](https://github.com/falese/seans-mfe-tool/blob/main/packages/runtime/src/daemon-channel.ts#L46)

True when the host's single physical socket is open.

##### Returns

`boolean`

True when the underlying socket is open and ready to send frames.

#### Implementation of

[`DaemonWebSocketClient`](../interfaces/DaemonWebSocketClient.md).[`connected`](../interfaces/DaemonWebSocketClient.md#connected)

***

### id

#### Get Signature

> **get** **id**(): `string`

Defined in: [packages/runtime/src/daemon-channel.ts:51](https://github.com/falese/seans-mfe-tool/blob/main/packages/runtime/src/daemon-channel.ts#L51)

The channel's address (slot id, or nested path for recursive hosts).

##### Returns

`string`

## Methods

### child()

> **child**(`subId`): `DaemonChannel`

Defined in: [packages/runtime/src/daemon-channel.ts:59](https://github.com/falese/seans-mfe-tool/blob/main/packages/runtime/src/daemon-channel.ts#L59)

Open a nested channel for an MFE composed inside this one. The id composes
into a path so the control plane reasons about nested slots uniformly.

#### Parameters

##### subId

`string`

#### Returns

`DaemonChannel`

***

### close()

> **close**(): `void`

Defined in: [packages/runtime/src/daemon-channel.ts:78](https://github.com/falese/seans-mfe-tool/blob/main/packages/runtime/src/daemon-channel.ts#L78)

Retire this channel when its MFE is unmounted: drop its listeners and
nested channels, and detach it from its parent so keys stop reaching an
MFE that is no longer on screen.

#### Returns

`void`

***

### deliver()

> **deliver**(`stateKey`, `stateData`): `void`

Defined in: [packages/runtime/src/daemon-channel.ts:90](https://github.com/falese/seans-mfe-tool/blob/main/packages/runtime/src/daemon-channel.ts#L90)

Host-side: deliver a control-plane state key to this channel's listeners
and every nested channel's (ADR-132 §4). The channel does no matching —
each MFE decides whether the key concerns it. A throwing listener cannot
stop delivery to the others.

#### Parameters

##### stateKey

`string`

##### stateData

`Record`\<`string`, `unknown`\>

#### Returns

`void`

***

### mutation()

> **mutation**(`_query`, `variables`, `_timeoutMs?`): `Promise`\<`boolean`\>

Defined in: [packages/runtime/src/daemon-channel.ts:107](https://github.com/falese/seans-mfe-tool/blob/main/packages/runtime/src/daemon-channel.ts#L107)

`updateControlPlaneState` sends `sendMessage($m)` with `m` = a JSON-encoded
action envelope. Decode it, stamp the channel id for per-slot attribution,
and route it over the host's single socket rather than opening a new one.
Returns true once the envelope is handed to the transport.

#### Parameters

##### \_query

`string`

##### variables

`Record`\<`string`, `unknown`\>

##### \_timeoutMs?

`number`

#### Returns

`Promise`\<`boolean`\>

#### Implementation of

[`DaemonWebSocketClient`](../interfaces/DaemonWebSocketClient.md).[`mutation`](../interfaces/DaemonWebSocketClient.md#mutation)

***

### onStateKey()

> **onStateKey**(`listener`): () => `void`

Defined in: [packages/runtime/src/daemon-channel.ts:66](https://github.com/falese/seans-mfe-tool/blob/main/packages/runtime/src/daemon-channel.ts#L66)

Listen for state keys the host delivers down this channel (ADR-132 §3).

#### Parameters

##### listener

[`StateKeyListener`](../type-aliases/StateKeyListener.md)

#### Returns

> (): `void`

##### Returns

`void`

#### Implementation of

[`DaemonWebSocketClient`](../interfaces/DaemonWebSocketClient.md).[`onStateKey`](../interfaces/DaemonWebSocketClient.md#onstatekey)
