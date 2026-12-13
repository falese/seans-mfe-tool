[**seans-mfe-tool API reference**](../../../README.md)

***

[seans-mfe-tool API reference](../../../README.md) / [dsl/src](../README.md) / QuerySpecSchema

# Variable: QuerySpecSchema

> `const` **QuerySpecSchema**: `ZodObject`\<\{ `name`: `ZodString`; `refetchOn`: `ZodArray`\<`ZodString`\>; \}, `$strict`\>

Defined in: [packages/dsl/src/schema.ts:493](https://github.com/falese/seans-mfe-tool/blob/main/packages/dsl/src/schema.ts#L493)

A named BFF query and the control-plane state keys that make it stale
(ADR-132 §1). The query document stays in feature code; the manifest names
the dependency, so the runtime knows what to re-run when a key arrives.
