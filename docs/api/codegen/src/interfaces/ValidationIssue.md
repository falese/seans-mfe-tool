[**seans-mfe-tool API reference**](../../../README.md)

***

[seans-mfe-tool API reference](../../../README.md) / [codegen/src](../README.md) / ValidationIssue

# Interface: ValidationIssue

Defined in: [packages/codegen/src/validate.ts:88](https://github.com/falese/seans-mfe-tool/blob/main/packages/codegen/src/validate.ts#L88)

## Properties

### actual?

> `optional` **actual**: `string`

Defined in: [packages/codegen/src/validate.ts:92](https://github.com/falese/seans-mfe-tool/blob/main/packages/codegen/src/validate.ts#L92)

***

### expected?

> `optional` **expected**: `string`

Defined in: [packages/codegen/src/validate.ts:91](https://github.com/falese/seans-mfe-tool/blob/main/packages/codegen/src/validate.ts#L91)

***

### fix?

> `optional` **fix**: `string`

Defined in: [packages/codegen/src/validate.ts:99](https://github.com/falese/seans-mfe-tool/blob/main/packages/codegen/src/validate.ts#L99)

What to do about it, for rules that can say.

***

### location?

> `optional` **location**: `string`

Defined in: [packages/codegen/src/validate.ts:97](https://github.com/falese/seans-mfe-tool/blob/main/packages/codegen/src/validate.ts#L97)

`path:line` for issues found in a specific source file.

***

### message

> **message**: `string`

Defined in: [packages/codegen/src/validate.ts:90](https://github.com/falese/seans-mfe-tool/blob/main/packages/codegen/src/validate.ts#L90)

***

### package?

> `optional` **package**: `string`

Defined in: [packages/codegen/src/validate.ts:93](https://github.com/falese/seans-mfe-tool/blob/main/packages/codegen/src/validate.ts#L93)

***

### rule

> **rule**: [`ValidationRule`](../type-aliases/ValidationRule.md)

Defined in: [packages/codegen/src/validate.ts:89](https://github.com/falese/seans-mfe-tool/blob/main/packages/codegen/src/validate.ts#L89)

***

### severity?

> `optional` **severity**: [`ValidationSeverity`](../type-aliases/ValidationSeverity.md)

Defined in: [packages/codegen/src/validate.ts:95](https://github.com/falese/seans-mfe-tool/blob/main/packages/codegen/src/validate.ts#L95)

Defaults to `error` when absent.
