# ADR 0003 - A review subagent checks that the memory bank and ADRs keep up with a change

Status: Active (2026-12-07)

## Decision

- **Before a pull request is opened, and before more commits go to an open one, the `pr-review` subagent reviews the branch** (`.claude/agents/pr-review.md`), and what it finds is fixed or answered in the pull request.
- **It judges, above all, whether `memory/` still says what the code does** (a sentence the change made false, a behaviour nothing describes) **and whether every decision the change makes has an ADR**, new or amended and listed in `memory/adr/index.md`; then the rest of "Reviewing a pull request" in CONTRIBUTING.md.
- **It reports and changes nothing**; the agent that wrote the change makes the fixes.
- **The same file is in every project made from this template**; a change to it is made in all of them.

## Why

The memory bank is the source of truth only while it keeps up with the code: the next agent reads it before the code, so a document a change made false misleads every task after.

- **Meaning, not file names.** Whether a change made a document false, or decided something worth an ADR, depends on what it does. A script that fails a pull request whose code changed without `memory/`, or whose config changed without an ADR, sees only which files changed: it asks for a document after a refactor and misses a decision made in code alone. It was tried and dropped for this subagent.
- **A reviewer that has read the bank.** The subagent reads the spec and the ADRs the index points to for the code the diff touches, as the human reviewer would, and says which section to change.

## Trade-offs

- **Nothing enforces it**: no CI check fails a pull request the subagent never saw. The human reviewer's checklist asks the same questions.
- **A model's judgment varies** from run to run; it is advice for the author, not a gate.
