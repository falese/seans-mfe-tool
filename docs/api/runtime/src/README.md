[**seans-mfe-tool API reference**](../../README.md)

***

[seans-mfe-tool API reference](../../README.md) / runtime/src

# runtime/src

## Classes

- [BaseMFE](classes/BaseMFE.md)
- [ContextFactory](classes/ContextFactory.md)
- [DaemonChannel](classes/DaemonChannel.md)
- [GraphQLTransportWsDaemonTransport](classes/GraphQLTransportWsDaemonTransport.md)
- [LayoutManager](classes/LayoutManager.md)

## Interfaces

- [AdaptorHelpers](interfaces/AdaptorHelpers.md)
- [ChannelTransport](interfaces/ChannelTransport.md)
- [Context](interfaces/Context.md)
- [ControlPlaneStatePusher](interfaces/ControlPlaneStatePusher.md)
- [ControlPlaneStateResult](interfaces/ControlPlaneStateResult.md)
- [DaemonEnvelope](interfaces/DaemonEnvelope.md)
- [DaemonTransport](interfaces/DaemonTransport.md)
- [DaemonWebSocketClient](interfaces/DaemonWebSocketClient.md)
- [DescribeResult](interfaces/DescribeResult.md)
- [EmitResult](interfaces/EmitResult.md)
- [ExperienceAdaptor](interfaces/ExperienceAdaptor.md)
- [HealthResult](interfaces/HealthResult.md)
- [ImperativeHandleOptions](interfaces/ImperativeHandleOptions.md)
- [LayoutHostLike](interfaces/LayoutHostLike.md)
- [LayoutManagerConfig](interfaces/LayoutManagerConfig.md)
- [LoadResult](interfaces/LoadResult.md)
- [ModuleFederationAdaptorOptions](interfaces/ModuleFederationAdaptorOptions.md)
- [MountableLifecycle](interfaces/MountableLifecycle.md)
- [PushControlPlaneStateOptions](interfaces/PushControlPlaneStateOptions.md)
- [QueryError](interfaces/QueryError.md)
- [QueryInput](interfaces/QueryInput.md)
- [QueryResult](interfaces/QueryResult.md)
- [RenderResult](interfaces/RenderResult.md)
- [SchemaResult](interfaces/SchemaResult.md)
- [SlotElementLike](interfaces/SlotElementLike.md)
- [SlotErrorInfo](interfaces/SlotErrorInfo.md)
- [TelemetryEvent](interfaces/TelemetryEvent.md)
- [UserContext](interfaces/UserContext.md)
- [ValidationIssue](interfaces/ValidationIssue.md)
- [WebSocketLike](interfaces/WebSocketLike.md)

## Type Aliases

- [MFEState](type-aliases/MFEState.md)
- [QueryResultListener](type-aliases/QueryResultListener.md)
- [StateKeyListener](type-aliases/StateKeyListener.md)
- [TransportStatus](type-aliases/TransportStatus.md)
- [UnmountFn](type-aliases/UnmountFn.md)

## Variables

- [htmlAdaptor](variables/htmlAdaptor.md)
- [jsonAdaptor](variables/jsonAdaptor.md)
- [moduleFederationAdaptor](variables/moduleFederationAdaptor.md)
- [SLOT\_STAMP\_ATTRIBUTES](variables/SLOT_STAMP_ATTRIBUTES.md)
- [VALID\_TRANSITIONS](variables/VALID_TRANSITIONS.md)

## Functions

- [cacheResult](functions/cacheResult.md)
- [checkPermissions](functions/checkPermissions.md)
- [createImperativeHandle](functions/createImperativeHandle.md)
- [createModuleFederationAdaptor](functions/createModuleFederationAdaptor.md)
- [handleError](functions/handleError.md)
- [logTelemetry](functions/logTelemetry.md)
- [pushControlPlaneState](functions/pushControlPlaneState.md)
- [rateLimitCheck](functions/rateLimitCheck.md)
- [remoteOriginAllowed](functions/remoteOriginAllowed.md)
- [sanitizeInputs](functions/sanitizeInputs.md)
- [validateInputs](functions/validateInputs.md)
- [validateJWT](functions/validateJWT.md)

## References

### BusinessError

Re-exports [BusinessError](../../contracts/src/classes/BusinessError.md)

***

### classifyHttpOutcome

Re-exports [classifyHttpOutcome](../../contracts/src/functions/classifyHttpOutcome.md)

***

### createSlotAddressRegistry

Re-exports [createSlotAddressRegistry](../../contracts/src/functions/createSlotAddressRegistry.md)

***

### createSlotContract

Re-exports [createSlotContract](../../contracts/src/functions/createSlotContract.md)

***

### HttpOutcome

Re-exports [HttpOutcome](../../contracts/src/interfaces/HttpOutcome.md)

***

### httpOutcomeError

Re-exports [httpOutcomeError](../../contracts/src/functions/httpOutcomeError.md)

***

### HttpOutcomeType

Re-exports [HttpOutcomeType](../../contracts/src/type-aliases/HttpOutcomeType.md)

***

### ImperativeMountHandle

Re-exports [ImperativeMountHandle](../../contracts/src/interfaces/ImperativeMountHandle.md)

***

### NetworkError

Re-exports [NetworkError](../../contracts/src/classes/NetworkError.md)

***

### ProvidedSlotDeclaration

Re-exports [ProvidedSlotDeclaration](../../contracts/src/interfaces/ProvidedSlotDeclaration.md)

***

### ProvideSlotFn

Re-exports [ProvideSlotFn](../../contracts/src/type-aliases/ProvideSlotFn.md)

***

### SecurityError

Re-exports [SecurityError](../../contracts/src/classes/SecurityError.md)

***

### SlotAddressRegistry

Re-exports [SlotAddressRegistry](../../contracts/src/interfaces/SlotAddressRegistry.md)

***

### SlotContract

Re-exports [SlotContract](../../contracts/src/interfaces/SlotContract.md)

***

### SlotProviderDeclarations

Re-exports [SlotProviderDeclarations](../../contracts/src/interfaces/SlotProviderDeclarations.md)

***

### SlotTargetRejection

Re-exports [SlotTargetRejection](../../contracts/src/type-aliases/SlotTargetRejection.md)

***

### SlotTargetResult

Re-exports [SlotTargetResult](../../contracts/src/type-aliases/SlotTargetResult.md)

***

### SystemError

Re-exports [SystemError](../../contracts/src/classes/SystemError.md)

***

### TimeoutError

Re-exports [TimeoutError](../../contracts/src/classes/TimeoutError.md)

***

### toProvidedSlotAddress

Re-exports [toProvidedSlotAddress](../../contracts/src/functions/toProvidedSlotAddress.md)

***

### ValidationError

Re-exports [ValidationError](../../contracts/src/classes/ValidationError.md)
