[**seans-mfe-tool API reference**](../../../README.md)

***

[seans-mfe-tool API reference](../../../README.md) / [codegen/src](../README.md) / MfeValidationResult

# Interface: MfeValidationResult

Defined in: [packages/codegen/src/validate.ts:107](https://github.com/falese/seans-mfe-tool/blob/main/packages/codegen/src/validate.ts#L107)

## Properties

### checked

> **checked**: [`ValidationRule`](../type-aliases/ValidationRule.md)[]

Defined in: [packages/codegen/src/validate.ts:111](https://github.com/falese/seans-mfe-tool/blob/main/packages/codegen/src/validate.ts#L111)

Rules that were evaluated (framework-dependent).

***

### issues

> **issues**: [`ValidationIssue`](ValidationIssue.md)[]

Defined in: [packages/codegen/src/validate.ts:112](https://github.com/falese/seans-mfe-tool/blob/main/packages/codegen/src/validate.ts#L112)

***

### ok

> **ok**: `boolean`

Defined in: [packages/codegen/src/validate.ts:109](https://github.com/falese/seans-mfe-tool/blob/main/packages/codegen/src/validate.ts#L109)

False only when at least one issue is an `error` — warnings do not fail.
