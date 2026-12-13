[**seans-mfe-tool API reference**](../../../README.md)

***

[seans-mfe-tool API reference](../../../README.md) / [codegen/src](../README.md) / PUBLIC\_SPECS

# Variable: PUBLIC\_SPECS

> `const` **PUBLIC\_SPECS**: [`FileSpec`](../interfaces/FileSpec.md)[]

Defined in: [packages/codegen/src/variants/shared.ts:73](https://github.com/falese/seans-mfe-tool/blob/main/packages/codegen/src/variants/shared.ts#L73)

Public assets. `demo.html` and `favicon.ico` are optional: a variant may
legitimately not ship them (an Angular MFE is served through the Angular
builder and has no standalone demo page), and warning about that printed two
lines per Angular MFE on every run.

`index.html` is required — an MFE with no HTML entry cannot be served — but
not necessarily HERE: a variant whose entry is the root `index.html`
(`rootHtmlEntry`, Vite's convention) emits it from its own specs, and a
`public/index.html` beside it would be copied over the built page (ADR-132).
