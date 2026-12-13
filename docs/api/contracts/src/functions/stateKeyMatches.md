[**seans-mfe-tool API reference**](../../../README.md)

***

[seans-mfe-tool API reference](../../../README.md) / [contracts/src](../README.md) / stateKeyMatches

# Function: stateKeyMatches()

> **stateKeyMatches**(`pattern`, `key`): `boolean`

Defined in: [packages/contracts/src/state-key-grammar.ts:40](https://github.com/falese/seans-mfe-tool/blob/main/packages/contracts/src/state-key-grammar.ts#L40)

True when `key` is matched by `pattern`. An exact pattern matches only an
equal key; `prefix.*` matches any key with at least one more segment after
`prefix`. An invalid pattern matches nothing.

## Parameters

### pattern

`string`

### key

`string`

## Returns

`boolean`
