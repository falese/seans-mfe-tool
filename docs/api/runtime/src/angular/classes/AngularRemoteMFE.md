[**seans-mfe-tool API reference**](../../../../README.md)

***

[seans-mfe-tool API reference](../../../../README.md) / [runtime/src/angular](../README.md) / AngularRemoteMFE

# Class: AngularRemoteMFE

Defined in: [packages/runtime/src/angular-remote-mfe.ts:56](https://github.com/falese/seans-mfe-tool/blob/main/packages/runtime/src/angular-remote-mfe.ts#L56)

AngularRemoteMFE class for Angular Module Federation remotes

Mounts standalone components via bootstrapApplication() from
@angular/platform-browser. Tracks an ApplicationRef per containerId so
re-renders destroy and re-bootstrap cleanly.

## Extends

- [`BaseRemoteMFE`](../../base-remote-mfe/classes/BaseRemoteMFE.md)

## Constructors

### Constructor

> **new AngularRemoteMFE**(`manifest`, `deps`): `AngularRemoteMFE`

Defined in: [packages/runtime/src/base-mfe.ts:136](https://github.com/falese/seans-mfe-tool/blob/main/packages/runtime/src/base-mfe.ts#L136)

#### Parameters

##### manifest

###### authorization?

`unknown` = `...`

###### bundler?

`string` = `...`

###### capabilities

`Record`\<`string`, \{ `authorization?`: `string`; `description?`: `string`; `handler?`: `string`; `inputs?`: `object`[]; `lifecycle?`: \{ `after?`: `Record`\<`string`, \{ `contained?`: ... \| ... \| ...; `description?`: ... \| ...; `errorHandling?`: ... \| ...; `handler`: ... \| ...; `mandatory?`: ... \| ... \| ...; `onTimeout?`: ... \| ... \| ... \| ...; `source?`: ... \| ...; `timeout?`: ... \| ...; \}\>[]; `before?`: `Record`\<`string`, \{ `contained?`: ... \| ... \| ...; `description?`: ... \| ...; `errorHandling?`: ... \| ...; `handler`: ... \| ...; `mandatory?`: ... \| ... \| ...; `onTimeout?`: ... \| ... \| ... \| ...; `source?`: ... \| ...; `timeout?`: ... \| ...; \}\>[]; `error?`: `Record`\<`string`, \{ `contained?`: ... \| ... \| ...; `description?`: ... \| ...; `errorHandling?`: ... \| ...; `handler`: ... \| ...; `mandatory?`: ... \| ... \| ...; `onTimeout?`: ... \| ... \| ... \| ...; `source?`: ... \| ...; `timeout?`: ... \| ...; \}\>[]; `main?`: `Record`\<`string`, \{ `contained?`: ... \| ... \| ...; `description?`: ... \| ...; `errorHandling?`: ... \| ...; `handler`: ... \| ...; `mandatory?`: ... \| ... \| ...; `onTimeout?`: ... \| ... \| ... \| ...; `source?`: ... \| ...; `timeout?`: ... \| ...; \}\>[]; \}; `outputs?`: `object`[]; `type`: `"platform"` \| `"domain"`; \}\>[] = `...`

###### category?

`string` = `...`

###### data?

\{ `generatedFrom?`: `object`[]; `mockSwitch?`: \{ `enabled`: `boolean`; \}; `plugins?`: `Record`\<`string`, `unknown`\>[]; `queries?`: `object`[]; `serve?`: \{ `endpoint`: `string`; `playground`: `boolean`; \}; `sources`: `object`[]; `transforms?`: `Record`\<`string`, `unknown`\>[]; \} = `...`

###### data.generatedFrom?

`object`[] = `...`

###### data.mockSwitch?

\{ `enabled`: `boolean`; \} = `...`

###### data.mockSwitch.enabled

`boolean` = `...`

###### data.plugins?

`Record`\<`string`, `unknown`\>[] = `...`

###### data.queries?

`object`[] = `...`

Named queries and the state keys that refetch them (ADR-132).

###### data.serve?

\{ `endpoint`: `string`; `playground`: `boolean`; \} = `...`

###### data.serve.endpoint

`string` = `...`

###### data.serve.playground

`boolean` = `...`

###### data.sources

`object`[] = `...`

###### data.transforms?

`Record`\<`string`, `unknown`\>[] = `...`

###### dependencies?

\{ `design-system?`: `Record`\<`string`, `string`\>; `mfes?`: `Record`\<`string`, `string`\>; `runtime?`: `Record`\<`string`, `string`\>; \} = `...`

###### dependencies.design-system?

`Record`\<`string`, `string`\> = `...`

###### dependencies.mfes?

`Record`\<`string`, `string`\> = `...`

###### dependencies.runtime?

`Record`\<`string`, `string`\> = `...`

###### description?

`string` = `...`

###### discovery?

`string` = `...`

###### endpoint?

`string` = `...`

###### framework?

`string` = `...`

###### hosts?

`object`[] = `...`

###### language

`"javascript"` \| `"typescript"` \| `"python"` \| `"go"` \| `"rust"` \| `"java"` = `...`

###### name

`string` = `...`

###### owner?

`string` = `...`

###### performance?

\{ `caching?`: \{ `enabled`: `boolean`; `strategies?`: `object`[]; `ttl`: `number`; \}; `filterSchema?`: \{ `enabled`: `boolean`; `filters?`: `string`[]; \}; `observability?`: \{ `opentelemetry?`: \{ `enabled`: `boolean`; `exporters?`: `object`[]; `sampling?`: \{ `probability`: `number`; \}; `serviceName?`: `string`; \}; `prometheus?`: \{ `enabled`: `boolean`; `endpoint`: `string`; `port`: `number`; \}; \}; `rateLimit?`: \{ `config?`: `object`[]; `enabled`: `boolean`; \}; \} = `...`

###### performance.caching?

\{ `enabled`: `boolean`; `strategies?`: `object`[]; `ttl`: `number`; \} = `...`

###### performance.caching.enabled

`boolean` = `...`

###### performance.caching.strategies?

`object`[] = `...`

###### performance.caching.ttl

`number` = `...`

###### performance.filterSchema?

\{ `enabled`: `boolean`; `filters?`: `string`[]; \} = `...`

###### performance.filterSchema.enabled

`boolean` = `...`

###### performance.filterSchema.filters?

`string`[] = `...`

###### performance.observability?

\{ `opentelemetry?`: \{ `enabled`: `boolean`; `exporters?`: `object`[]; `sampling?`: \{ `probability`: `number`; \}; `serviceName?`: `string`; \}; `prometheus?`: \{ `enabled`: `boolean`; `endpoint`: `string`; `port`: `number`; \}; \} = `...`

###### performance.observability.opentelemetry?

\{ `enabled`: `boolean`; `exporters?`: `object`[]; `sampling?`: \{ `probability`: `number`; \}; `serviceName?`: `string`; \} = `...`

###### performance.observability.opentelemetry.enabled

`boolean` = `...`

###### performance.observability.opentelemetry.exporters?

`object`[] = `...`

###### performance.observability.opentelemetry.sampling?

\{ `probability`: `number`; \} = `...`

###### performance.observability.opentelemetry.sampling.probability

`number` = `...`

###### performance.observability.opentelemetry.serviceName?

`string` = `...`

###### performance.observability.prometheus?

\{ `enabled`: `boolean`; `endpoint`: `string`; `port`: `number`; \} = `...`

###### performance.observability.prometheus.enabled

`boolean` = `...`

###### performance.observability.prometheus.endpoint

`string` = `...`

###### performance.observability.prometheus.port

`number` = `...`

###### performance.rateLimit?

\{ `config?`: `object`[]; `enabled`: `boolean`; \} = `...`

###### performance.rateLimit.config?

`object`[] = `...`

###### performance.rateLimit.enabled

`boolean` = `...`

###### providesSlots?

`object`[] = `...`

###### remoteEntry?

`string` = `...`

###### tags?

`string`[] = `...`

###### targets?

\{\[`key`: `string`\]: `Record`\<`string`, `unknown`\>; `rust?`: \{ `capabilities?`: `string`[]; `crateName?`: `string`; `edition`: `"2021"` \| `"2024"`; `wasm`: `boolean`; \}; `swift?`: \{ `bundleId?`: `string`; `capabilities?`: `string`[]; `deploymentTarget`: `string`; `moduleName?`: `string`; `swiftToolsVersion`: `string`; \}; `web?`: \{ `bundler?`: `string`; `framework?`: `string`; \}; \} = `...`

###### targets.rust?

\{ `capabilities?`: `string`[]; `crateName?`: `string`; `edition`: `"2021"` \| `"2024"`; `wasm`: `boolean`; \} = `...`

###### targets.rust.capabilities?

`string`[] = `...`

###### targets.rust.crateName?

`string` = `...`

###### targets.rust.edition

`"2021"` \| `"2024"` = `...`

###### targets.rust.wasm

`boolean` = `...`

###### targets.swift?

\{ `bundleId?`: `string`; `capabilities?`: `string`[]; `deploymentTarget`: `string`; `moduleName?`: `string`; `swiftToolsVersion`: `string`; \} = `...`

###### targets.swift.bundleId?

`string` = `...`

###### targets.swift.capabilities?

`string`[] = `...`

###### targets.swift.deploymentTarget

`string` = `...`

###### targets.swift.moduleName?

`string` = `...`

###### targets.swift.swiftToolsVersion

`string` = `...`

###### targets.web?

\{ `bundler?`: `string`; `framework?`: `string`; \} = `...`

###### targets.web.bundler?

`string` = `...`

###### targets.web.framework?

`string` = `...`

###### transforms?

`string`[] = `...`

###### type

`"tool"` \| `"agent"` \| `"feature"` \| `"service"` \| `"remote"` \| `"shell"` \| `"bff"` = `...`

###### version

`string` = `...`

##### deps

`BaseMFEDependencies` = `{}`

#### Returns

`AngularRemoteMFE`

#### Inherited from

[`BaseRemoteMFE`](../../base-remote-mfe/classes/BaseRemoteMFE.md).[`constructor`](../../base-remote-mfe/classes/BaseRemoteMFE.md#constructor)

## Properties

### availableComponents

> `protected` **availableComponents**: `string`[] = `[]`

Defined in: [packages/runtime/src/base-remote-mfe.ts:117](https://github.com/falese/seans-mfe-tool/blob/main/packages/runtime/src/base-remote-mfe.ts#L117)

#### Inherited from

[`BaseRemoteMFE`](../../base-remote-mfe/classes/BaseRemoteMFE.md).[`availableComponents`](../../base-remote-mfe/classes/BaseRemoteMFE.md#availablecomponents)

***

### container

> `protected` **container**: [`ModuleFederationContainer`](../../base-remote-mfe/interfaces/ModuleFederationContainer.md) \| `null` = `null`

Defined in: [packages/runtime/src/base-remote-mfe.ts:116](https://github.com/falese/seans-mfe-tool/blob/main/packages/runtime/src/base-remote-mfe.ts#L116)

#### Inherited from

[`BaseRemoteMFE`](../../base-remote-mfe/classes/BaseRemoteMFE.md).[`container`](../../base-remote-mfe/classes/BaseRemoteMFE.md#container)

***

### currentComponentId

> `protected` **currentComponentId**: `string` \| `null` = `null`

Defined in: [packages/runtime/src/base-remote-mfe.ts:124](https://github.com/falese/seans-mfe-tool/blob/main/packages/runtime/src/base-remote-mfe.ts#L124)

ID of the currently mounted component; used as actionRecord.componentId

#### Inherited from

[`BaseRemoteMFE`](../../base-remote-mfe/classes/BaseRemoteMFE.md).[`currentComponentId`](../../base-remote-mfe/classes/BaseRemoteMFE.md#currentcomponentid)

***

### deps

> `protected` `readonly` **deps**: `BaseMFEDependencies`

Defined in: [packages/runtime/src/base-mfe.ts:107](https://github.com/falese/seans-mfe-tool/blob/main/packages/runtime/src/base-mfe.ts#L107)

DI dependencies

#### Inherited from

[`BaseRemoteMFE`](../../base-remote-mfe/classes/BaseRemoteMFE.md).[`deps`](../../base-remote-mfe/classes/BaseRemoteMFE.md#deps)

***

### manifest

> `protected` `readonly` **manifest**: `object`

Defined in: [packages/runtime/src/base-mfe.ts:104](https://github.com/falese/seans-mfe-tool/blob/main/packages/runtime/src/base-mfe.ts#L104)

DSL manifest for this MFE

#### authorization?

> `optional` **authorization**: `unknown`

#### bundler?

> `optional` **bundler**: `string`

#### capabilities

> **capabilities**: `Record`\<`string`, \{ `authorization?`: `string`; `description?`: `string`; `handler?`: `string`; `inputs?`: `object`[]; `lifecycle?`: \{ `after?`: `Record`\<`string`, \{ `contained?`: ... \| ... \| ...; `description?`: ... \| ...; `errorHandling?`: ... \| ...; `handler`: ... \| ...; `mandatory?`: ... \| ... \| ...; `onTimeout?`: ... \| ... \| ... \| ...; `source?`: ... \| ...; `timeout?`: ... \| ...; \}\>[]; `before?`: `Record`\<`string`, \{ `contained?`: ... \| ... \| ...; `description?`: ... \| ...; `errorHandling?`: ... \| ...; `handler`: ... \| ...; `mandatory?`: ... \| ... \| ...; `onTimeout?`: ... \| ... \| ... \| ...; `source?`: ... \| ...; `timeout?`: ... \| ...; \}\>[]; `error?`: `Record`\<`string`, \{ `contained?`: ... \| ... \| ...; `description?`: ... \| ...; `errorHandling?`: ... \| ...; `handler`: ... \| ...; `mandatory?`: ... \| ... \| ...; `onTimeout?`: ... \| ... \| ... \| ...; `source?`: ... \| ...; `timeout?`: ... \| ...; \}\>[]; `main?`: `Record`\<`string`, \{ `contained?`: ... \| ... \| ...; `description?`: ... \| ...; `errorHandling?`: ... \| ...; `handler`: ... \| ...; `mandatory?`: ... \| ... \| ...; `onTimeout?`: ... \| ... \| ... \| ...; `source?`: ... \| ...; `timeout?`: ... \| ...; \}\>[]; \}; `outputs?`: `object`[]; `type`: `"platform"` \| `"domain"`; \}\>[]

#### category?

> `optional` **category**: `string`

#### data?

> `optional` **data**: `object`

##### data.generatedFrom?

> `optional` **generatedFrom**: `object`[]

##### data.mockSwitch?

> `optional` **mockSwitch**: `object`

##### data.mockSwitch.enabled

> **enabled**: `boolean`

##### data.plugins?

> `optional` **plugins**: `Record`\<`string`, `unknown`\>[]

##### data.queries?

> `optional` **queries**: `object`[]

Named queries and the state keys that refetch them (ADR-132).

##### data.serve?

> `optional` **serve**: `object`

##### data.serve.endpoint

> **endpoint**: `string`

##### data.serve.playground

> **playground**: `boolean`

##### data.sources

> **sources**: `object`[]

##### data.transforms?

> `optional` **transforms**: `Record`\<`string`, `unknown`\>[]

#### dependencies?

> `optional` **dependencies**: `object`

##### dependencies.design-system?

> `optional` **design-system**: `Record`\<`string`, `string`\>

##### dependencies.mfes?

> `optional` **mfes**: `Record`\<`string`, `string`\>

##### dependencies.runtime?

> `optional` **runtime**: `Record`\<`string`, `string`\>

#### description?

> `optional` **description**: `string`

#### discovery?

> `optional` **discovery**: `string`

#### endpoint?

> `optional` **endpoint**: `string`

#### framework?

> `optional` **framework**: `string`

#### hosts?

> `optional` **hosts**: `object`[]

#### language

> **language**: `"javascript"` \| `"typescript"` \| `"python"` \| `"go"` \| `"rust"` \| `"java"`

#### name

> **name**: `string`

#### owner?

> `optional` **owner**: `string`

#### performance?

> `optional` **performance**: `object`

##### performance.caching?

> `optional` **caching**: `object`

##### performance.caching.enabled

> **enabled**: `boolean`

##### performance.caching.strategies?

> `optional` **strategies**: `object`[]

##### performance.caching.ttl

> **ttl**: `number`

##### performance.filterSchema?

> `optional` **filterSchema**: `object`

##### performance.filterSchema.enabled

> **enabled**: `boolean`

##### performance.filterSchema.filters?

> `optional` **filters**: `string`[]

##### performance.observability?

> `optional` **observability**: `object`

##### performance.observability.opentelemetry?

> `optional` **opentelemetry**: `object`

##### performance.observability.opentelemetry.enabled

> **enabled**: `boolean`

##### performance.observability.opentelemetry.exporters?

> `optional` **exporters**: `object`[]

##### performance.observability.opentelemetry.sampling?

> `optional` **sampling**: `object`

##### performance.observability.opentelemetry.sampling.probability

> **probability**: `number`

##### performance.observability.opentelemetry.serviceName?

> `optional` **serviceName**: `string`

##### performance.observability.prometheus?

> `optional` **prometheus**: `object`

##### performance.observability.prometheus.enabled

> **enabled**: `boolean`

##### performance.observability.prometheus.endpoint

> **endpoint**: `string`

##### performance.observability.prometheus.port

> **port**: `number`

##### performance.rateLimit?

> `optional` **rateLimit**: `object`

##### performance.rateLimit.config?

> `optional` **config**: `object`[]

##### performance.rateLimit.enabled

> **enabled**: `boolean`

#### providesSlots?

> `optional` **providesSlots**: `object`[]

#### remoteEntry?

> `optional` **remoteEntry**: `string`

#### tags?

> `optional` **tags**: `string`[]

#### targets?

> `optional` **targets**: `object`

##### Index Signature

\[`key`: `string`\]: `Record`\<`string`, `unknown`\>

##### targets.rust?

> `optional` **rust**: `object`

##### targets.rust.capabilities?

> `optional` **capabilities**: `string`[]

##### targets.rust.crateName?

> `optional` **crateName**: `string`

##### targets.rust.edition

> **edition**: `"2021"` \| `"2024"`

##### targets.rust.wasm

> **wasm**: `boolean`

##### targets.swift?

> `optional` **swift**: `object`

##### targets.swift.bundleId?

> `optional` **bundleId**: `string`

##### targets.swift.capabilities?

> `optional` **capabilities**: `string`[]

##### targets.swift.deploymentTarget

> **deploymentTarget**: `string`

##### targets.swift.moduleName?

> `optional` **moduleName**: `string`

##### targets.swift.swiftToolsVersion

> **swiftToolsVersion**: `string`

##### targets.web?

> `optional` **web**: `object`

##### targets.web.bundler?

> `optional` **bundler**: `string`

##### targets.web.framework?

> `optional` **framework**: `string`

#### transforms?

> `optional` **transforms**: `string`[]

#### type

> **type**: `"tool"` \| `"agent"` \| `"feature"` \| `"service"` \| `"remote"` \| `"shell"` \| `"bff"`

#### version

> **version**: `string`

#### Inherited from

[`BaseRemoteMFE`](../../base-remote-mfe/classes/BaseRemoteMFE.md).[`manifest`](../../base-remote-mfe/classes/BaseRemoteMFE.md#manifest)

***

### mountedComponent

> `protected` **mountedComponent**: \{ `component`: `string`; `element`: `unknown`; `props`: `Record`\<`string`, `unknown`\>; \} \| `null` = `null`

Defined in: [packages/runtime/src/base-remote-mfe.ts:118](https://github.com/falese/seans-mfe-tool/blob/main/packages/runtime/src/base-remote-mfe.ts#L118)

#### Inherited from

[`BaseRemoteMFE`](../../base-remote-mfe/classes/BaseRemoteMFE.md).[`mountedComponent`](../../base-remote-mfe/classes/BaseRemoteMFE.md#mountedcomponent)

***

### state

> `protected` **state**: `"error"` \| `"uninitialized"` \| `"loading"` \| `"ready"` \| `"rendering"` \| `"destroyed"` = `MFE_LIFECYCLE_INITIAL_STATE`

Defined in: [packages/runtime/src/base-mfe.ts:110](https://github.com/falese/seans-mfe-tool/blob/main/packages/runtime/src/base-mfe.ts#L110)

Current lifecycle state

#### Inherited from

[`BaseRemoteMFE`](../../base-remote-mfe/classes/BaseRemoteMFE.md).[`state`](../../base-remote-mfe/classes/BaseRemoteMFE.md#state)

***

### stateHistory

> `protected` **stateHistory**: `object`[] = `[]`

Defined in: [packages/runtime/src/base-mfe.ts:113](https://github.com/falese/seans-mfe-tool/blob/main/packages/runtime/src/base-mfe.ts#L113)

State transition history (for debugging)

#### from

> **from**: `"error"` \| `"uninitialized"` \| `"loading"` \| `"ready"` \| `"rendering"` \| `"destroyed"`

#### timestamp

> **timestamp**: `Date`

#### to

> **to**: `"error"` \| `"uninitialized"` \| `"loading"` \| `"ready"` \| `"rendering"` \| `"destroyed"`

#### Inherited from

[`BaseRemoteMFE`](../../base-remote-mfe/classes/BaseRemoteMFE.md).[`stateHistory`](../../base-remote-mfe/classes/BaseRemoteMFE.md#statehistory)

## Methods

### assertState()

> `protected` **assertState**(...`expectedStates`): `void`

Defined in: [packages/runtime/src/base-mfe.ts:183](https://github.com/falese/seans-mfe-tool/blob/main/packages/runtime/src/base-mfe.ts#L183)

Assert that current state matches expected state

#### Parameters

##### expectedStates

...(`"error"` \| `"uninitialized"` \| `"loading"` \| `"ready"` \| `"rendering"` \| `"destroyed"`)[]

#### Returns

`void`

#### Throws

Error if state doesn't match

#### Inherited from

[`BaseRemoteMFE`](../../base-remote-mfe/classes/BaseRemoteMFE.md).[`assertState`](../../base-remote-mfe/classes/BaseRemoteMFE.md#assertstate)

***

### attachControlPlane()

> **attachControlPlane**(`wsClient`): `void`

Defined in: [packages/runtime/src/base-mfe.ts:150](https://github.com/falese/seans-mfe-tool/blob/main/packages/runtime/src/base-mfe.ts#L150)

Attach a daemon control-plane socket after construction (ADR-057).

Generated MFEs are built without deps; when a host composes one
(LayoutManager, ADR-055) it injects a per-slot virtual channel here so the
platform capability `updateControlPlaneState` rides the host's single
physical socket. `deps` is readonly, but `wsClient` is a mutable member of
it. Idempotent: re-attaching replaces the channel.

#### Parameters

##### wsClient

[`DaemonWebSocketClient`](../../interfaces/DaemonWebSocketClient.md)

#### Returns

`void`

#### Inherited from

[`BaseRemoteMFE`](../../base-remote-mfe/classes/BaseRemoteMFE.md).[`attachControlPlane`](../../base-remote-mfe/classes/BaseRemoteMFE.md#attachcontrolplane)

***

### authorizeAccess()

> **authorizeAccess**(`context`): `Promise`\<`boolean`\>

Defined in: [packages/runtime/src/base-mfe.ts:701](https://github.com/falese/seans-mfe-tool/blob/main/packages/runtime/src/base-mfe.ts#L701)

AuthorizeAccess capability: Check authorization

#### Parameters

##### context

[`Context`](../../interfaces/Context.md)

#### Returns

`Promise`\<`boolean`\>

#### Inherited from

[`BaseRemoteMFE`](../../base-remote-mfe/classes/BaseRemoteMFE.md).[`authorizeAccess`](../../base-remote-mfe/classes/BaseRemoteMFE.md#authorizeaccess)

***

### describe()

> **describe**(`context`): `Promise`\<[`DescribeResult`](../../interfaces/DescribeResult.md)\>

Defined in: [packages/runtime/src/base-mfe.ts:715](https://github.com/falese/seans-mfe-tool/blob/main/packages/runtime/src/base-mfe.ts#L715)

Describe capability: Return MFE metadata

#### Parameters

##### context

[`Context`](../../interfaces/Context.md)

#### Returns

`Promise`\<[`DescribeResult`](../../interfaces/DescribeResult.md)\>

#### Inherited from

[`BaseRemoteMFE`](../../base-remote-mfe/classes/BaseRemoteMFE.md).[`describe`](../../base-remote-mfe/classes/BaseRemoteMFE.md#describe)

***

### doAuthorizeAccess()

> `protected` **doAuthorizeAccess**(`_context`): `Promise`\<`boolean`\>

Defined in: [packages/runtime/src/base-remote-mfe.ts:531](https://github.com/falese/seans-mfe-tool/blob/main/packages/runtime/src/base-remote-mfe.ts#L531)

Implement authorization logic for this MFE

#### Parameters

##### \_context

[`Context`](../../interfaces/Context.md)

#### Returns

`Promise`\<`boolean`\>

#### Inherited from

[`BaseRemoteMFE`](../../base-remote-mfe/classes/BaseRemoteMFE.md).[`doAuthorizeAccess`](../../base-remote-mfe/classes/BaseRemoteMFE.md#doauthorizeaccess)

***

### doDescribe()

> `protected` **doDescribe**(`_context`): `Promise`\<[`DescribeResult`](../../interfaces/DescribeResult.md)\>

Defined in: [packages/runtime/src/base-remote-mfe.ts:555](https://github.com/falese/seans-mfe-tool/blob/main/packages/runtime/src/base-remote-mfe.ts#L555)

Implement describe logic for this MFE

#### Parameters

##### \_context

[`Context`](../../interfaces/Context.md)

#### Returns

`Promise`\<[`DescribeResult`](../../interfaces/DescribeResult.md)\>

#### Inherited from

[`BaseRemoteMFE`](../../base-remote-mfe/classes/BaseRemoteMFE.md).[`doDescribe`](../../base-remote-mfe/classes/BaseRemoteMFE.md#dodescribe)

***

### doEmit()

> `protected` **doEmit**(`context`): `Promise`\<[`EmitResult`](../../interfaces/EmitResult.md)\>

Defined in: [packages/runtime/src/base-remote-mfe.ts:572](https://github.com/falese/seans-mfe-tool/blob/main/packages/runtime/src/base-remote-mfe.ts#L572)

Implement telemetry emission logic for this MFE

#### Parameters

##### context

[`Context`](../../interfaces/Context.md)

#### Returns

`Promise`\<[`EmitResult`](../../interfaces/EmitResult.md)\>

#### Inherited from

[`BaseRemoteMFE`](../../base-remote-mfe/classes/BaseRemoteMFE.md).[`doEmit`](../../base-remote-mfe/classes/BaseRemoteMFE.md#doemit)

***

### doHealth()

> `protected` **doHealth**(`_context`): `Promise`\<[`HealthResult`](../../interfaces/HealthResult.md)\>

Defined in: [packages/runtime/src/base-remote-mfe.ts:536](https://github.com/falese/seans-mfe-tool/blob/main/packages/runtime/src/base-remote-mfe.ts#L536)

Implement health check logic for this MFE

#### Parameters

##### \_context

[`Context`](../../interfaces/Context.md)

#### Returns

`Promise`\<[`HealthResult`](../../interfaces/HealthResult.md)\>

#### Inherited from

[`BaseRemoteMFE`](../../base-remote-mfe/classes/BaseRemoteMFE.md).[`doHealth`](../../base-remote-mfe/classes/BaseRemoteMFE.md#dohealth)

***

### doLoad()

> `protected` **doLoad**(`context`): `Promise`\<[`LoadResult`](../../interfaces/LoadResult.md)\>

Defined in: [packages/runtime/src/base-remote-mfe.ts:184](https://github.com/falese/seans-mfe-tool/blob/main/packages/runtime/src/base-remote-mfe.ts#L184)

Implement load logic for Module Federation remote

REQ-RUNTIME-001: Atomic operation with three phases:
1. Entry: Fetch remote entry + container
2. Mount: Initialize container, wire shared deps
3. Enable-render: Prepare MFE state for render phase

#### Parameters

##### context

[`Context`](../../interfaces/Context.md)

#### Returns

`Promise`\<[`LoadResult`](../../interfaces/LoadResult.md)\>

#### Inherited from

[`BaseRemoteMFE`](../../base-remote-mfe/classes/BaseRemoteMFE.md).[`doLoad`](../../base-remote-mfe/classes/BaseRemoteMFE.md#doload)

***

### doQuery()

> `protected` **doQuery**(`context`): `Promise`\<[`QueryResult`](../../interfaces/QueryResult.md)\>

Defined in: [packages/runtime/src/base-mfe.ts:937](https://github.com/falese/seans-mfe-tool/blob/main/packages/runtime/src/base-mfe.ts#L937)

Execute a GraphQL query against this MFE's BFF endpoint.

Default implementation dispatches `context.inputs.document` + `context.inputs.variables`
to the BFF URL resolved in priority order: context.inputs.bffUrl →
deps.bffUrl → BFF_URL env var → manifest.endpoint + manifest.data.serve.endpoint →
manifest.data.serve.endpoint → '/graphql'. See the numbered comment in the body
for the authoritative order.

An MFE with no `data:` section (and no explicit bffUrl override) has no BFF —
it returns `{ data: null }` rather than dialing a non-existent endpoint, so
the query capability is uniform across every MFE and both frameworks (ADR-070).

Override in concrete subclasses for typed, operation-specific queries:

  protected async doQuery(context: Context): Promise<QueryResult> {
    const { document, variables } = context.inputs as QueryInput;
    const data = await bffQuery(document, variables, {
      ...(context.jwt ? { Authorization: `Bearer ${context.jwt}` } : {}),
    });
    return { data };
  }

#### Parameters

##### context

[`Context`](../../interfaces/Context.md)

#### Returns

`Promise`\<[`QueryResult`](../../interfaces/QueryResult.md)\>

#### Inherited from

[`BaseRemoteMFE`](../../base-remote-mfe/classes/BaseRemoteMFE.md).[`doQuery`](../../base-remote-mfe/classes/BaseRemoteMFE.md#doquery)

***

### doRefresh()

> `protected` **doRefresh**(`_context`): `Promise`\<`void`\>

Defined in: [packages/runtime/src/base-remote-mfe.ts:527](https://github.com/falese/seans-mfe-tool/blob/main/packages/runtime/src/base-remote-mfe.ts#L527)

Implement refresh logic for this MFE

#### Parameters

##### \_context

[`Context`](../../interfaces/Context.md)

#### Returns

`Promise`\<`void`\>

#### Inherited from

[`BaseRemoteMFE`](../../base-remote-mfe/classes/BaseRemoteMFE.md).[`doRefresh`](../../base-remote-mfe/classes/BaseRemoteMFE.md#dorefresh)

***

### doRender()

> `protected` **doRender**(`context`): `Promise`\<[`RenderResult`](../../interfaces/RenderResult.md)\>

Defined in: [packages/runtime/src/base-remote-mfe.ts:313](https://github.com/falese/seans-mfe-tool/blob/main/packages/runtime/src/base-remote-mfe.ts#L313)

Implement render logic for Module Federation remote

REQ-RUNTIME-004: Component-aware rendering with:
- Component selection from available components
- Props validation and passing
- Error boundary integration
- DOM mounting delegated to the framework-specific mountComponent()

#### Parameters

##### context

[`Context`](../../interfaces/Context.md)

#### Returns

`Promise`\<[`RenderResult`](../../interfaces/RenderResult.md)\>

#### Inherited from

[`BaseRemoteMFE`](../../base-remote-mfe/classes/BaseRemoteMFE.md).[`doRender`](../../base-remote-mfe/classes/BaseRemoteMFE.md#dorender)

***

### doSchema()

> `protected` **doSchema**(`_context`): `Promise`\<[`SchemaResult`](../../interfaces/SchemaResult.md)\>

Defined in: [packages/runtime/src/base-remote-mfe.ts:565](https://github.com/falese/seans-mfe-tool/blob/main/packages/runtime/src/base-remote-mfe.ts#L565)

Implement schema retrieval logic for this MFE

#### Parameters

##### \_context

[`Context`](../../interfaces/Context.md)

#### Returns

`Promise`\<[`SchemaResult`](../../interfaces/SchemaResult.md)\>

#### Inherited from

[`BaseRemoteMFE`](../../base-remote-mfe/classes/BaseRemoteMFE.md).[`doSchema`](../../base-remote-mfe/classes/BaseRemoteMFE.md#doschema)

***

### doUpdateControlPlaneState()

> `protected` **doUpdateControlPlaneState**(`context`): `Promise`\<[`ControlPlaneStateResult`](../../interfaces/ControlPlaneStateResult.md)\>

Defined in: [packages/runtime/src/base-remote-mfe.ts:602](https://github.com/falese/seans-mfe-tool/blob/main/packages/runtime/src/base-remote-mfe.ts#L602)

Push domain state to the daemon control plane for registry re-evaluation.

Module Federation MFEs run in the browser, so this sends a GraphQL mutation
over the existing WebSocket connection to the daemon:

  mutation SendAction($input: ActionInput!) {
    sendAction(input: $input) { correlationId acknowledged }
  }

The daemon forwards to Registry handleMessage → rules engine re-evaluation.
The registry may resolve a new MFE + capability, which arrives via the
Subscription.messages channel the Renderer is already subscribed to.

#### Parameters

##### context

[`Context`](../../interfaces/Context.md)

#### Returns

`Promise`\<[`ControlPlaneStateResult`](../../interfaces/ControlPlaneStateResult.md)\>

#### Inherited from

[`BaseRemoteMFE`](../../base-remote-mfe/classes/BaseRemoteMFE.md).[`doUpdateControlPlaneState`](../../base-remote-mfe/classes/BaseRemoteMFE.md#doupdatecontrolplanestate)

***

### emit()

> **emit**(`context`): `Promise`\<[`EmitResult`](../../interfaces/EmitResult.md)\>

Defined in: [packages/runtime/src/base-mfe.ts:840](https://github.com/falese/seans-mfe-tool/blob/main/packages/runtime/src/base-mfe.ts#L840)

Emit capability: Emit telemetry/events

#### Parameters

##### context

[`Context`](../../interfaces/Context.md)

#### Returns

`Promise`\<[`EmitResult`](../../interfaces/EmitResult.md)\>

#### Inherited from

[`BaseRemoteMFE`](../../base-remote-mfe/classes/BaseRemoteMFE.md).[`emit`](../../base-remote-mfe/classes/BaseRemoteMFE.md#emit)

***

### emitTelemetry()

> `protected` **emitTelemetry**(`name`, `capability`, `phase`, `status`, `extra?`): `void`

Defined in: [packages/runtime/src/base-remote-mfe.ts:158](https://github.com/falese/seans-mfe-tool/blob/main/packages/runtime/src/base-remote-mfe.ts#L158)

Emit a telemetry event with the standard shape shared by every checkpoint
in doLoad()/doRender(): `metadata.mfe` is always set, extra metadata is
merged in, and `duration` is set at the top level only when provided.
No-ops when no telemetry service is injected.

#### Parameters

##### name

`string`

##### capability

`string`

##### phase

`string`

##### status

`"error"` | `"success"` | `"start"` | `"end"` | `"failure"`

##### extra?

###### duration?

`number`

###### metadata?

`Record`\<`string`, `unknown`\>

#### Returns

`void`

#### Inherited from

[`BaseRemoteMFE`](../../base-remote-mfe/classes/BaseRemoteMFE.md).[`emitTelemetry`](../../base-remote-mfe/classes/BaseRemoteMFE.md#emittelemetry)

***

### executeLifecycle()

> `protected` **executeLifecycle**(`capability`, `phase`, `context`): `Promise`\<`void`\>

Defined in: [packages/runtime/src/base-mfe.ts:239](https://github.com/falese/seans-mfe-tool/blob/main/packages/runtime/src/base-mfe.ts#L239)

Execute lifecycle hooks for a capability phase

#### Parameters

##### capability

`string`

Capability name (load, render, etc.)

##### phase

Lifecycle phase (before, main, after, error)

`"error"` | `"before"` | `"main"` | `"after"`

##### context

[`Context`](../../interfaces/Context.md)

Execution context

#### Returns

`Promise`\<`void`\>

#### Inherited from

[`BaseRemoteMFE`](../../base-remote-mfe/classes/BaseRemoteMFE.md).[`executeLifecycle`](../../base-remote-mfe/classes/BaseRemoteMFE.md#executelifecycle)

***

### extractAvailableComponents()

> `protected` **extractAvailableComponents**(): `string`[]

Defined in: [packages/runtime/src/base-remote-mfe.ts:461](https://github.com/falese/seans-mfe-tool/blob/main/packages/runtime/src/base-remote-mfe.ts#L461)

Extract available components from manifest.

Primary:  render.components array when explicitly declared.
Fallback: all non-platform capability names (domain capabilities).
          This allows MFEs to work without a render capability block
          while still exposing their domain features as mountable components.

#### Returns

`string`[]

#### Inherited from

[`BaseRemoteMFE`](../../base-remote-mfe/classes/BaseRemoteMFE.md).[`extractAvailableComponents`](../../base-remote-mfe/classes/BaseRemoteMFE.md#extractavailablecomponents)

***

### extractCapabilities()

> `protected` **extractCapabilities**(): `CapabilityMetadata`[]

Defined in: [packages/runtime/src/base-remote-mfe.ts:494](https://github.com/falese/seans-mfe-tool/blob/main/packages/runtime/src/base-remote-mfe.ts#L494)

Extract capability metadata from manifest (REQ-RUNTIME-003)

#### Returns

`CapabilityMetadata`[]

#### Inherited from

[`BaseRemoteMFE`](../../base-remote-mfe/classes/BaseRemoteMFE.md).[`extractCapabilities`](../../base-remote-mfe/classes/BaseRemoteMFE.md#extractcapabilities)

***

### fetchContainer()

> `protected` **fetchContainer**(`remoteEntry`): `Promise`\<[`ModuleFederationContainer`](../../base-remote-mfe/interfaces/ModuleFederationContainer.md)\>

Defined in: [packages/runtime/src/base-remote-mfe.ts:431](https://github.com/falese/seans-mfe-tool/blob/main/packages/runtime/src/base-remote-mfe.ts#L431)

Fetch Module Federation container from remote entry.

Stubbed for now — a real implementation loads remoteEntry.js, initializes
the federation shared scope, and returns the container interface. The
webpack/rspack federation runtimes are structurally compatible here.

#### Parameters

##### remoteEntry

`string`

#### Returns

`Promise`\<[`ModuleFederationContainer`](../../base-remote-mfe/interfaces/ModuleFederationContainer.md)\>

#### Inherited from

[`BaseRemoteMFE`](../../base-remote-mfe/classes/BaseRemoteMFE.md).[`fetchContainer`](../../base-remote-mfe/classes/BaseRemoteMFE.md#fetchcontainer)

***

### getSharedDependencies()

> `protected` **getSharedDependencies**(): `Record`\<`string`, `unknown`\>

Defined in: [packages/runtime/src/angular-remote-mfe.ts:68](https://github.com/falese/seans-mfe-tool/blob/main/packages/runtime/src/angular-remote-mfe.ts#L68)

Get shared dependencies for Module Federation (Angular singletons).

Angular requires singleton + strictVersion across host + remotes — two
@angular/core instances cause "Two copies of Angular" runtime errors.
zone.js loads eagerly because Angular bootstrap is zone-dependent and
must be available synchronously.

#### Returns

`Record`\<`string`, `unknown`\>

#### Overrides

[`BaseRemoteMFE`](../../base-remote-mfe/classes/BaseRemoteMFE.md).[`getSharedDependencies`](../../base-remote-mfe/classes/BaseRemoteMFE.md#getshareddependencies)

***

### getState()

> **getState**(): `"error"` \| `"uninitialized"` \| `"loading"` \| `"ready"` \| `"rendering"` \| `"destroyed"`

Defined in: [packages/runtime/src/base-mfe.ts:175](https://github.com/falese/seans-mfe-tool/blob/main/packages/runtime/src/base-mfe.ts#L175)

Get current state

#### Returns

`"error"` \| `"uninitialized"` \| `"loading"` \| `"ready"` \| `"rendering"` \| `"destroyed"`

#### Inherited from

[`BaseRemoteMFE`](../../base-remote-mfe/classes/BaseRemoteMFE.md).[`getState`](../../base-remote-mfe/classes/BaseRemoteMFE.md#getstate)

***

### health()

> **health**(`context`): `Promise`\<[`HealthResult`](../../interfaces/HealthResult.md)\>

Defined in: [packages/runtime/src/base-mfe.ts:708](https://github.com/falese/seans-mfe-tool/blob/main/packages/runtime/src/base-mfe.ts#L708)

Health capability: Check MFE health status

#### Parameters

##### context

[`Context`](../../interfaces/Context.md)

#### Returns

`Promise`\<[`HealthResult`](../../interfaces/HealthResult.md)\>

#### Inherited from

[`BaseRemoteMFE`](../../base-remote-mfe/classes/BaseRemoteMFE.md).[`health`](../../base-remote-mfe/classes/BaseRemoteMFE.md#health)

***

### inControlPlane()

> **inControlPlane**(): `boolean`

Defined in: [packages/runtime/src/base-mfe.ts:164](https://github.com/falese/seans-mfe-tool/blob/main/packages/runtime/src/base-mfe.ts#L164)

Whether a host has composed this MFE: the LayoutManager attaches its
control plane to every MFE it mounts (ADR-057), and nothing else does. A
ported monolith's data functions read through the BFF when this is true
and run the monolith's own code when it is not (ADR-128 §1).

#### Returns

`boolean`

#### Inherited from

[`BaseRemoteMFE`](../../base-remote-mfe/classes/BaseRemoteMFE.md).[`inControlPlane`](../../base-remote-mfe/classes/BaseRemoteMFE.md#incontrolplane)

***

### invokeCustomHandler()

> `protected` **invokeCustomHandler**(`name`, `context`): `Promise`\<`void`\>

Defined in: [packages/runtime/src/base-mfe.ts:473](https://github.com/falese/seans-mfe-tool/blob/main/packages/runtime/src/base-mfe.ts#L473)

Invoke a custom handler from developer implementation

#### Parameters

##### name

`string`

##### context

[`Context`](../../interfaces/Context.md)

#### Returns

`Promise`\<`void`\>

#### Throws

Error if custom handler not found

#### Inherited from

[`BaseRemoteMFE`](../../base-remote-mfe/classes/BaseRemoteMFE.md).[`invokeCustomHandler`](../../base-remote-mfe/classes/BaseRemoteMFE.md#invokecustomhandler)

***

### invokeHandler()

> `protected` **invokeHandler**(`handlerName`, `context`): `Promise`\<`void`\>

Defined in: [packages/runtime/src/base-mfe.ts:415](https://github.com/falese/seans-mfe-tool/blob/main/packages/runtime/src/base-mfe.ts#L415)

Invoke a handler by name (platform.* or custom.*)

REQ-058: Platform handlers resolved from standard library
REQ-057: Custom handlers resolved from developer class

WHY (ADR-079): this is THE seam. `deps.customHandlers` is consulted here,
inside the hook loop, which means a substituted handler still runs under
every guarantee ADR-002 makes — containment, main-phase propagation,
telemetry on failure. BaseMFE once had a second seam,
`deps.lifecycleExecutor`, wrapped around the whole phase loop; anything
injected there skipped all of it silently. It was deleted rather than
documented. Substituting execution means providing a handler, not
replacing the engine — so a new injection point that can bypass
`executeHook` does not belong in this class.

#### Parameters

##### handlerName

`string`

##### context

[`Context`](../../interfaces/Context.md)

#### Returns

`Promise`\<`void`\>

#### Inherited from

[`BaseRemoteMFE`](../../base-remote-mfe/classes/BaseRemoteMFE.md).[`invokeHandler`](../../base-remote-mfe/classes/BaseRemoteMFE.md#invokehandler)

***

### invokePlatformHandler()

> `protected` **invokePlatformHandler**(`name`, `context`): `Promise`\<`void`\>

Defined in: [packages/runtime/src/base-mfe.ts:458](https://github.com/falese/seans-mfe-tool/blob/main/packages/runtime/src/base-mfe.ts#L458)

Invoke a platform handler from the standard library — a flat, statically
built map (PLATFORM_HANDLER_LIBRARY), so resolution is a single lookup.

WHY (ADR-076, superseding ADR-025): platform handlers are plain exported
async functions of shape (context) => Promise<unknown>, resolved by their
literal export name. The earlier design gave each one a class implementing
a PlatformHandler interface, registered into a PlatformHandlerRegistry —
ceremony that bought nothing, because ADR-002's before/main/after/error
model already decides when a handler runs. Adding a handler is now
exporting a function from ./handlers; nothing registers it anywhere.

#### Parameters

##### name

`string`

##### context

[`Context`](../../interfaces/Context.md)

#### Returns

`Promise`\<`void`\>

#### Throws

Error if platform handler not found

#### Inherited from

[`BaseRemoteMFE`](../../base-remote-mfe/classes/BaseRemoteMFE.md).[`invokePlatformHandler`](../../base-remote-mfe/classes/BaseRemoteMFE.md#invokeplatformhandler)

***

### load()

> **load**(`context`): `Promise`\<[`LoadResult`](../../interfaces/LoadResult.md)\>

Defined in: [packages/runtime/src/base-mfe.ts:680](https://github.com/falese/seans-mfe-tool/blob/main/packages/runtime/src/base-mfe.ts#L680)

Load capability: Initialize and prepare MFE for use

#### Parameters

##### context

[`Context`](../../interfaces/Context.md)

#### Returns

`Promise`\<[`LoadResult`](../../interfaces/LoadResult.md)\>

#### Inherited from

[`BaseRemoteMFE`](../../base-remote-mfe/classes/BaseRemoteMFE.md).[`load`](../../base-remote-mfe/classes/BaseRemoteMFE.md#load)

***

### loadDomainComponent()

> `protected` **loadDomainComponent**(`_name`): `Promise`\<`unknown`\>

Defined in: [packages/runtime/src/base-remote-mfe.ts:517](https://github.com/falese/seans-mfe-tool/blob/main/packages/runtime/src/base-remote-mfe.ts#L517)

Override in subclass to load the named domain component.
Called by doRender() instead of going through the Module Federation container API.

#### Parameters

##### \_name

`string`

#### Returns

`Promise`\<`unknown`\>

#### Inherited from

[`BaseRemoteMFE`](../../base-remote-mfe/classes/BaseRemoteMFE.md).[`loadDomainComponent`](../../base-remote-mfe/classes/BaseRemoteMFE.md#loaddomaincomponent)

***

### mountComponent()

> `protected` **mountComponent**(`Component`, `props`, `containerId`): `Promise`\<`unknown`\>

Defined in: [packages/runtime/src/angular-remote-mfe.ts:97](https://github.com/falese/seans-mfe-tool/blob/main/packages/runtime/src/angular-remote-mfe.ts#L97)

Mount an Angular standalone component to the DOM via bootstrapApplication().

Angular's standalone bootstrap is selector-driven: the platform looks up
the component's selector in the DOM and replaces it. We inject the
selector tag into the containerId element, then bootstrap.

Re-renders destroy the prior ApplicationRef before re-bootstrapping —
Angular doesn't expose a simple "update inputs on existing app" idiom
for standalone bootstrap. Props are applied to the bootstrapped instance
after the initial component is created.

#### Parameters

##### Component

`unknown`

##### props

`Record`\<`string`, `unknown`\>

##### containerId

`string`

#### Returns

`Promise`\<`unknown`\>

#### Overrides

[`BaseRemoteMFE`](../../base-remote-mfe/classes/BaseRemoteMFE.md).[`mountComponent`](../../base-remote-mfe/classes/BaseRemoteMFE.md#mountcomponent)

***

### onQueryResult()

> **onQueryResult**(`name`, `listener`): () => `void`

Defined in: [packages/runtime/src/base-mfe.ts:747](https://github.com/falese/seans-mfe-tool/blob/main/packages/runtime/src/base-mfe.ts#L747)

Listen for every result of a named query — the first fetch and each
refetch (ADR-132 §2). The name must be declared in `data.queries`.
Returns an unsubscribe function.

#### Parameters

##### name

`string`

##### listener

[`QueryResultListener`](../../type-aliases/QueryResultListener.md)

#### Returns

> (): `void`

##### Returns

`void`

#### Inherited from

[`BaseRemoteMFE`](../../base-remote-mfe/classes/BaseRemoteMFE.md).[`onQueryResult`](../../base-remote-mfe/classes/BaseRemoteMFE.md#onqueryresult)

***

### query()

> **query**(`context`): `Promise`\<[`QueryResult`](../../interfaces/QueryResult.md)\>

Defined in: [packages/runtime/src/base-mfe.ts:729](https://github.com/falese/seans-mfe-tool/blob/main/packages/runtime/src/base-mfe.ts#L729)

Query capability: Execute data query

#### Parameters

##### context

[`Context`](../../interfaces/Context.md)

#### Returns

`Promise`\<[`QueryResult`](../../interfaces/QueryResult.md)\>

#### Inherited from

[`BaseRemoteMFE`](../../base-remote-mfe/classes/BaseRemoteMFE.md).[`query`](../../base-remote-mfe/classes/BaseRemoteMFE.md#query)

***

### refresh()

> **refresh**(`context`): `Promise`\<`void`\>

Defined in: [packages/runtime/src/base-mfe.ts:694](https://github.com/falese/seans-mfe-tool/blob/main/packages/runtime/src/base-mfe.ts#L694)

Refresh capability: Refresh MFE data/state

#### Parameters

##### context

[`Context`](../../interfaces/Context.md)

#### Returns

`Promise`\<`void`\>

#### Inherited from

[`BaseRemoteMFE`](../../base-remote-mfe/classes/BaseRemoteMFE.md).[`refresh`](../../base-remote-mfe/classes/BaseRemoteMFE.md#refresh)

***

### render()

> **render**(`context`): `Promise`\<[`RenderResult`](../../interfaces/RenderResult.md)\>

Defined in: [packages/runtime/src/base-mfe.ts:687](https://github.com/falese/seans-mfe-tool/blob/main/packages/runtime/src/base-mfe.ts#L687)

Render capability: Render MFE UI into target container

#### Parameters

##### context

[`Context`](../../interfaces/Context.md)

#### Returns

`Promise`\<[`RenderResult`](../../interfaces/RenderResult.md)\>

#### Inherited from

[`BaseRemoteMFE`](../../base-remote-mfe/classes/BaseRemoteMFE.md).[`render`](../../base-remote-mfe/classes/BaseRemoteMFE.md#render)

***

### schema()

> **schema**(`context`): `Promise`\<[`SchemaResult`](../../interfaces/SchemaResult.md)\>

Defined in: [packages/runtime/src/base-mfe.ts:722](https://github.com/falese/seans-mfe-tool/blob/main/packages/runtime/src/base-mfe.ts#L722)

Schema capability: Return GraphQL/JSON schema

#### Parameters

##### context

[`Context`](../../interfaces/Context.md)

#### Returns

`Promise`\<[`SchemaResult`](../../interfaces/SchemaResult.md)\>

#### Inherited from

[`BaseRemoteMFE`](../../base-remote-mfe/classes/BaseRemoteMFE.md).[`schema`](../../base-remote-mfe/classes/BaseRemoteMFE.md#schema)

***

### transitionState()

> `protected` **transitionState**(`newState`): `void`

Defined in: [packages/runtime/src/base-mfe.ts:200](https://github.com/falese/seans-mfe-tool/blob/main/packages/runtime/src/base-mfe.ts#L200)

Transition to a new state

#### Parameters

##### newState

`"error"` | `"uninitialized"` | `"loading"` | `"ready"` | `"rendering"` | `"destroyed"`

#### Returns

`void`

#### Throws

Error if transition is invalid

#### Inherited from

[`BaseRemoteMFE`](../../base-remote-mfe/classes/BaseRemoteMFE.md).[`transitionState`](../../base-remote-mfe/classes/BaseRemoteMFE.md#transitionstate)

***

### unmount()

> **unmount**(`containerId`): `void`

Defined in: [packages/runtime/src/angular-remote-mfe.ts:214](https://github.com/falese/seans-mfe-tool/blob/main/packages/runtime/src/angular-remote-mfe.ts#L214)

Unmount a previously bootstrapped Angular application for the given container
and release the ApplicationRef. Call from the shell's lifecycle cleanup.

#### Parameters

##### containerId

`string`

#### Returns

`void`

#### Overrides

[`BaseRemoteMFE`](../../base-remote-mfe/classes/BaseRemoteMFE.md).[`unmount`](../../base-remote-mfe/classes/BaseRemoteMFE.md#unmount)

***

### updateControlPlaneState()

> **updateControlPlaneState**(`context`): `Promise`\<[`ControlPlaneStateResult`](../../interfaces/ControlPlaneStateResult.md)\>

Defined in: [packages/runtime/src/base-mfe.ts:865](https://github.com/falese/seans-mfe-tool/blob/main/packages/runtime/src/base-mfe.ts#L865)

UpdateControlPlaneState capability: Push domain state to the daemon so the
Registry can re-evaluate what should be shown.

This is distinct from emit() (telemetry/observers). Use this when internal
MFE state has changed in a way that should drive registry resolution:

  - Analysis complete → registry may transition to a DataVisualization MFE
  - Form submitted    → registry may resolve a Confirmation MFE
  - Wizard step done  → registry may resolve the next step's MFE
  - Error escalation  → registry may route to an EscalationHandler MFE

context.inputs must carry:
  stateKey: string             — semantic name ("analysis.complete", "form.submitted")
  stateData: Record<…>         — domain context the registry rules engine evaluates
  correlationId?: string       — links this update to the originating render/action

The daemon routes this through sendAction → Registry handleMessage.
The registry re-evaluates rules and may resolve a new MFE + capability.
Available from 'ready' or 'rendering' — an MFE can push state mid-render.

#### Parameters

##### context

[`Context`](../../interfaces/Context.md)

#### Returns

`Promise`\<[`ControlPlaneStateResult`](../../interfaces/ControlPlaneStateResult.md)\>

#### Inherited from

[`BaseRemoteMFE`](../../base-remote-mfe/classes/BaseRemoteMFE.md).[`updateControlPlaneState`](../../base-remote-mfe/classes/BaseRemoteMFE.md#updatecontrolplanestate)
