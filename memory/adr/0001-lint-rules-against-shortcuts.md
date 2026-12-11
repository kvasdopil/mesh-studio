# ADR 0001 - Lint rules against the shortcuts an agent takes

Status: Active (2026-12-07)

## Decision

- **No `any`, and nothing typed `any` is passed, returned, called or read** (`typescript/no-explicit-any`, `no-unsafe-argument`, `no-unsafe-assignment`, `no-unsafe-call`, `no-unsafe-member-access`, `no-unsafe-return`). A value of unknown shape is `unknown`, narrowed by a check.
- **No type assertion that narrows** (`typescript/no-unsafe-type-assertion`): `x as T` only where `x` already is a `T`; otherwise a type guard, a check that throws, or a better type at the source. Test files (`*.test.ts(x)`) may assert, to hand code a partial stub.
- **What comes from outside is checked where it comes in** (JSON, a form, a database row, an event's target), by one named guard per shape, never cast.
- **No `@ts-ignore` or `@ts-nocheck`**; `@ts-expect-error` only with a reason (`typescript/ban-ts-comment`).
- **A lint directive names its rule and says why** (`unicorn/no-abusive-eslint-disable`; the reason after `--` is checked by `scripts/check-source.ts`, `yarn lint:source`), and one that turns off nothing fails (`--report-unused-disable-directives` in `yarn lint`).
- **No import cycles** (`import/no-cycle`).
- **No TODO, FIXME, HACK or XXX comments** (`eslint/no-warning-comments`): finish it, or name what is left in the pull request so it can be a task.
- **Comments stay.** A comment says why the code is as it is; that is not banned.

## Why

An agent copies what the code already does, so a shortcut left in the code (a cast, a `@ts-ignore`, a "for now" comment) becomes the next agent's pattern. A lint rule runs every time; a line in AGENTS.md may not be read. The same rules run in every project made from this template, so a habit learned in one holds in the others.

- **Rules, not a comment ban.** A comment that explains a choice is what an agent needs most; the harm is in the comment that covers a shortcut, and in the shortcut itself, and those are what the rules catch.
- **A reason, not a ban, on suppressions.** Banning every directive leads to `as unknown as`, the same hole without a mark; a directive with its reason can be reviewed.

## Trade-offs

- **A guard can claim more than it checks**; the claim is made once, by name, where the value comes in, instead of at every cast.
- **oxlint's messages can't be reworded**: what to do instead of each rule is in AGENTS.md ("Lint rules").
