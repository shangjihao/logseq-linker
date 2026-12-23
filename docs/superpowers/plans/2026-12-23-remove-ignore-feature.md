# Remove Ignore Feature Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Remove all ignore functionality from Logseq Linker across runtime code, domain logic, tests, and documentation, leaving only `link` (including `Link All`) and `unlink`.

**Architecture:** Simplify `src/referenceReview.ts` to model only `"pending" | "excluded"` states without `ignored`, strip all ignore persistence, UI toggles/buttons, and CSS from `src/main.tsx`, and delete ignore-centric design docs and ADRs while updating `CONTEXT.md` and `AGENTS.md`.

**Tech Stack:** TypeScript 4.9, Vite 4, `@logseq/libs`, Vitest 0.34, ESLint 8, pnpm.

**Spec:** `docs/superpowers/specs/2026-12-23-remove-ignore-feature-design.md`

## Global Constraints

- Must pass `pnpm test`, `pnpm build`, and `pnpm exec eslint src --ext .ts,.tsx`.
- Preserve strict TypeScript, two-space indentation, semicolons, and double-quoted strings.
- Do not change existing `link`, `Link All`, `unlink`, alias matching, or non-matching block hiding behavior.
- Do not clean up previously written `ignoredBlocks` keys in existing users' `logseq.settings`.

## Review Focus

- Calling `reviewReference` on a block with no eligible canonical mention returns `state: "excluded"`, `occurrences: []`, `mutation: undefined`, `transition: undefined` (covered by Task 1 existing test).
- Calling `reviewReference` with `action: "link"` on a pending block returns `state: "pending"` and `transition: { from: "pending", to: "linked" }` (covered by Task 1 existing test).
- Unlinked reference header collapse/expand still toggles `Link All` visibility cleanly without throwing on a removed `Show Ignored` toggle (verified by TypeScript check and inspection in Task 2).
- Hiding blocks with no unlinked mentions (`HIDDEN_BY_LINKER` / `hideEmptyPageGroup`) still works after removing `IGNORED_BY_LINKER` and `applyIgnoredVisibility` (verified by code inspection and build in Task 2).
- No stale references to ignore persistence or deleted ADRs remain in `src/`, `CONTEXT.md`, `docs/adr/`, or `AGENTS.md` (verified by grep in Task 3).

---

### Task 1: Remove ignore state from `src/referenceReview.ts` and tests

**Files:**
- Modify: `src/referenceReview.ts:15-44,75-127`
- Test: `src/referenceReview.test.ts:1-147`

**Interfaces:**
- Consumes: `escapeRegExp` from `./utils`
- Produces:
  - `ReviewReferenceInput` without `ignored` (`{ target: ReferenceTarget; block: ReferenceBlock; action?: "link" }`)
  - `ReferenceReviewResult` with `state: "pending" | "excluded"` and `transition?: { from: "pending"; to: "linked" }`
  - `reviewReference(input: ReviewReferenceInput): ReferenceReviewResult`

- [ ] **Step 1: Update `src/referenceReview.test.ts` to remove ignore assertions**

Remove the `"links an Ignored Reference with the correct state transition"` test case and remove `ignored: false` from the remaining four `reviewReference(...)` calls in `src/referenceReview.test.ts`.

- [ ] **Step 2: Run tests to confirm TypeScript/test failure before implementation update**

Run: `pnpm build`
Expected: FAIL with TypeScript error indicating `ignored` is missing on `ReviewReferenceInput` in `src/referenceReview.test.ts` (or in `src/main.tsx`).

- [ ] **Step 3: Update `src/referenceReview.ts` to remove `ignored` input and `"ignored"` state**

In `src/referenceReview.ts`:
- Remove `ignored: boolean;` from `ReviewReferenceInput`.
- Narrow `ReferenceReviewResult["state"]` to `"pending" | "excluded"`.
- Narrow `ReferenceReviewResult["transition"]` `from` to `"pending"`.
- Simplify `state` computation in `reviewReference` to `occurrences.length === 0 ? "excluded" : "pending"`.

- [ ] **Step 4: Run unit tests to verify they pass**

Run: `pnpm test`
Expected: PASS (4 passed, 0 failed).

---

### Task 2: Remove ignore UI, persistence, and CSS from `src/main.tsx`

**Files:**
- Modify: `src/main.tsx`

**Interfaces:**
- Consumes: `reviewReference(input: ReviewReferenceInput): ReferenceReviewResult` and `ReferenceTarget` from `./referenceReview`
- Produces: Logseq plugin entry point supporting only `link`, `Link All`, and `unlink`

- [ ] **Step 1: Remove ignore state store and constants from `src/main.tsx`**

Remove `IGNORED_BY_LINKER`, `ignoredCache`, `loadIgnored`, `saveIgnored`, `isIgnored`, `addIgnored`, `removeIgnored`, and `showIgnored`.

- [ ] **Step 2: Remove `Show Ignored` toggle and `applyIgnoredVisibility` from `src/main.tsx`**

In `addUnlinkedHeaderButtons()`:
- Keep `Link All` button creation and collapse visibility handling.
- Remove the `Show Ignored` checkbox/label creation, its debug `console.info` logs, and its collapse visibility handling.
Remove `applyIgnoredVisibility()`.

- [ ] **Step 3: Remove per-block ignore button and `replaceIgnoreListener` from `src/main.tsx`**

- Change `addButton` signature to `addButton(blockEl: Element, target: ReferenceTarget)`.
- Remove `ignored: isIgnored(...)` from the `reviewReference(...)` call in `addButton`.
- Remove hiding `.ignore-button` after clicking `link`.
- Remove the entire `// Ignore button` block and `replaceIgnoreListener(...)`.
- In `addHighlight(blockEl: Element)`: remove `legacyIgnoredPageKey`, remove ignored-block hiding before highlight, update `addButton(blockEl, target)`, and remove the post-highlight `unignore` button switch.

- [ ] **Step 4: Clean up `main()` styles and lifecycle hooks in `src/main.tsx`**

- Remove `loadIgnored()` call in `main()`.
- Remove `button.ignore-button`, `button.ignore-button:hover`, `button.ignore-button.unignored`, `.${IGNORED_BY_LINKER}`, `.logseq-linker-show-ignored`, and `.logseq-linker-show-ignored input` from `logseq.provideStyle(...)`.
- Remove `showIgnored = false;` from `logseq.App.onRouteChanged(...)`.

- [ ] **Step 5: Verify build, tests, and lint pass**

Run: `pnpm test && pnpm build && pnpm exec eslint src --ext .ts,.tsx`
Expected: All three commands exit 0 with zero errors and zero warnings.

---

### Task 3: Remove obsolete ignore docs and update `CONTEXT.md` and `AGENTS.md`

**Files:**
- Delete: `docs/reference-review-design.md`
- Delete: `docs/adr/0001-graph-owns-reference-review-state.md`
- Delete: `docs/adr/0002-store-review-state-in-the-graph.md`
- Modify: `CONTEXT.md`
- Modify: `AGENTS.md`

**Interfaces:**
- Consumes: Final code structure from Tasks 1 and 2
- Produces: Clean domain vocabulary and repository guidelines aligned with link/unlink-only behavior

- [ ] **Step 1: Delete obsolete ignore design doc and ADRs**

Remove:
- `docs/reference-review-design.md`
- `docs/adr/0001-graph-owns-reference-review-state.md`
- `docs/adr/0002-store-review-state-in-the-graph.md`

- [ ] **Step 2: Update `CONTEXT.md`**

Update the intro sentence and remove `Ignored Reference` and `Review Queue`. Keep `Reference Target`, `Reference Candidate`, `Pending Reference` (defined as a Reference Candidate that has not yet been linked), and `Linked Reference`.

- [ ] **Step 3: Update `AGENTS.md`**

- In `Testing Guidelines`: remove `ignored-block persistence` from the manual verification checklist.
- In `Commit & Pull Request Guidelines`: replace `fix: preserve ignored blocks` with a link/unlink example (e.g. `fix: preserve alias casing`).

- [ ] **Step 4: Verify no stale ignore references remain and run full verification**

Run: `grep -rn -i "ignore" src CONTEXT.md AGENTS.md docs/adr docs/agents 2>/dev/null || true`
Expected: No matches.

Run: `pnpm test && pnpm build && pnpm exec eslint src --ext .ts,.tsx`
Expected: All three commands exit 0 with 4 passing tests, clean build, and clean ESLint.
