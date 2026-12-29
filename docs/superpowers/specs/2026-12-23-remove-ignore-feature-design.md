# Remove Ignore Feature Design

## Intent & Why

Simplify Logseq Linker back to a focused `link` and `unlink` plugin. Removing the ignore feature across code, tests, and documentation eliminates unused state management and keeps the repository aligned around a single clear scope.

## Goals, Non-Goals, Anti-Goals

- **Goals**:
  - Remove all ignore UI (`ignore`/`unignore` buttons, `Show Ignored` toggle), ignore state persistence (`logseq.settings.ignoredBlocks`), and ignore CSS/DOM visibility logic from `src/main.tsx`.
  - Remove `ignored` input and `"ignored"` state/transitions from `src/referenceReview.ts` and `src/referenceReview.test.ts`.
  - Remove obsolete ignore-centric design docs (`docs/reference-review-design.md`, `docs/adr/0001-graph-owns-reference-review-state.md`, `docs/adr/0002-store-review-state-in-the-graph.md`) and update `CONTEXT.md` and `AGENTS.md` to reflect link/unlink only.
- **Non-Goals**:
  - Changing how `link`, `Link All`, `unlink`, alias matching, or non-matching block hiding work.
  - Cleaning up previously written `ignoredBlocks` keys in existing users' `logseq.settings` (unused keys are harmless).
- **Anti-Goals**:
  - Breaking existing `link`, `Link All`, or `unlink` flows, or failing `pnpm test`, `pnpm build`, or ESLint.

## Constraints

- Must pass `pnpm test`, `pnpm build`, and `pnpm exec eslint src --ext .ts,.tsx`.
- Preserve existing TypeScript strictness, formatting, and Logseq DOM selector behavior for `link` and `unlink`.

## Approaches

1. **Full Removal (Selected)**: Remove ignore code, tests, and ignore-centric docs (`docs/reference-review-design.md`, `docs/adr/0001-*`, `docs/adr/0002-*`), and update `CONTEXT.md` and `AGENTS.md`. Keeps codebase and docs completely consistent.
2. **Code Removal + Deprecate Docs**: Same code changes, but retain obsolete docs marked `Deprecated`. Rejected because `docs/agents/domain.md` directs readers to treat `CONTEXT.md` and `docs/adr/` as active guidance, so stale docs would cause confusion.

## Decisions

- **User-decided**: Remove ignore everywhere (code, domain model, tests, and docs) and keep `link` and `unlink` only.
- **Builder calls**:
  - Keep `src/referenceReview.ts` as the Markdown-aware linking helper with states `"pending" | "excluded"` (without `ignored`).
  - Keep `CONTEXT.md` updated to describe only `Reference Target`, `Reference Candidate`, `Pending Reference`, and `Linked Reference`.
  - Remove the empty `docs/adr/` directory only if no ADRs remain (or leave git to drop empty dir automatically).

## Left to the Builder

- Exact cleanup of helper signatures and unused variables/CSS in `src/main.tsx` (such as removing `legacyIgnoredPageKey`, `showIgnored`, `IGNORED_BY_LINKER`, `applyIgnoredVisibility`, and `replaceIgnoreListener`).
- Exact wording of updated `CONTEXT.md` and `AGENTS.md` sections.
