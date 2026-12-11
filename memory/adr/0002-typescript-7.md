# ADR 0002 - TypeScript 7, with the strict module options

Status: Active (2026-12-07)

## Decision

- **TypeScript 7** (`typescript` 7.0.2, the native compiler), checked by `yarn typecheck` and, with the lint rules that need types, by `yarn lint` (oxlint with `oxlint-tsgolint`).
- **Versions are pinned exactly** in `package.json`, the same across projects made from this template, and moved together.
- **The module options TypeScript 7 expects**: `verbatimModuleSyntax` (a type-only import says `import type`), `erasableSyntaxOnly` (no `enum`, `namespace` or parameter properties, so Node can run a `.ts` file as it is, as it runs `scripts/`), `allowImportingTsExtensions`, `noUnusedLocals` and `noUnusedParameters`.
- **`types: ["node"]`** is listed: since TypeScript 6 no `@types` package is included unless named.

## Why

TypeScript 7 checks many times faster, which keeps `yarn lint` (type-aware) quick enough to run after every change. Erasable syntax lets Node run scripts without a build step.

## Trade-offs

- A package that ships only TypeScript 5 types for its own build tooling may need a newer version.
- `enum` and parameter properties are out; a union of strings and plain fields do the same.
