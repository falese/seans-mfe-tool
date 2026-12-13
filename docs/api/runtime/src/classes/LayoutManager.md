[**seans-mfe-tool API reference**](../../../README.md)

***

[seans-mfe-tool API reference](../../../README.md) / [runtime/src](../README.md) / LayoutManager

# Class: LayoutManager

Defined in: [packages/runtime/src/layout-manager.ts:125](https://github.com/falese/seans-mfe-tool/blob/main/packages/runtime/src/layout-manager.ts#L125)

## Constructors

### Constructor

> **new LayoutManager**(`config`): `LayoutManager`

Defined in: [packages/runtime/src/layout-manager.ts:152](https://github.com/falese/seans-mfe-tool/blob/main/packages/runtime/src/layout-manager.ts#L152)

#### Parameters

##### config

[`LayoutManagerConfig`](../interfaces/LayoutManagerConfig.md)

#### Returns

`LayoutManager`

## Accessors

### activeSlots

#### Get Signature

> **get** **activeSlots**(): `string`[]

Defined in: [packages/runtime/src/layout-manager.ts:195](https://github.com/falese/seans-mfe-tool/blob/main/packages/runtime/src/layout-manager.ts#L195)

Slot ids currently mounted (mainly for tests and shell debugging).

##### Returns

`string`[]

## Methods

### sendAction()

> **sendAction**(`componentId`, `actionType`, `data`): `Promise`\<`void`\>

Defined in: [packages/runtime/src/layout-manager.ts:437](https://github.com/falese/seans-mfe-tool/blob/main/packages/runtime/src/layout-manager.ts#L437)

Send an action up the control plane, carrying the session context.

#### Parameters

##### componentId

`string`

##### actionType

`string`

##### data

`Record`\<`string`, `unknown`\>

#### Returns

`Promise`\<`void`\>

***

### start()

> **start**(): `void`

Defined in: [packages/runtime/src/layout-manager.ts:160](https://github.com/falese/seans-mfe-tool/blob/main/packages/runtime/src/layout-manager.ts#L160)

Connect to the daemon. The layout stays empty until experiences arrive.

#### Returns

`void`

***

### stop()

> **stop**(): `Promise`\<`void`\>

Defined in: [packages/runtime/src/layout-manager.ts:177](https://github.com/falese/seans-mfe-tool/blob/main/packages/runtime/src/layout-manager.ts#L177)

#### Returns

`Promise`\<`void`\>
