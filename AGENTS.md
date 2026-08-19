# Repository Guidelines

## Project Structure & Module Organization

This repository is a Logseq plugin built with TypeScript and Vite. `src/main.tsx` is the plugin entry point and contains the Logseq API integration, DOM observers, linking behavior, and settings persistence. Keep shared helpers in `src/utils.ts`; UI modules belong in `src/*.tsx`, and global Tailwind directives live in `src/index.css`. Root-level files configure TypeScript, Vite, Tailwind, releases, and plugin metadata. `logo.svg` is the packaged icon, while `dist/` is generated output and should not be edited or committed.

## Build, Test, and Development Commands

- `pnpm install` installs dependencies; the preinstall guard rejects other package managers.
- `pnpm dev` starts Vite with Logseq-aware hot module replacement.
- `pnpm build` runs the strict TypeScript check and creates the production bundle in `dist/`.
- `pnpm exec eslint src --ext .ts,.tsx` applies the repository's ESLint rules.

For manual testing, enable Developer Mode in Logseq, choose **Load unpacked plugin**, and select the repository root (the directory containing `package.json`), not `dist/`.

## Coding Style & Naming Conventions

Use strict TypeScript, two-space indentation, semicolons, and double-quoted strings. Follow existing naming: `camelCase` for functions and variables, `PascalCase` for React components and types, and `UPPER_SNAKE_CASE` for module constants. Prefer small typed helpers around Logseq and DOM operations. ESLint extends the recommended TypeScript and React rules; address warnings before submitting changes.

## Testing Guidelines

No automated test framework or coverage threshold is configured. Every change must at least pass `pnpm build` and the ESLint command above. Manually verify affected flows in Logseq, especially page aliases, collapsed unlinked-reference sections, ignored-block persistence, and repeated DOM updates. If adding tests, place them beside the implementation as `*.test.ts` or `*.test.tsx` and add the runner command to `package.json`.

## Commit & Pull Request Guidelines

Git history is currently minimal, but releases use the Conventional Commits parser. Write subjects such as `feat: add bulk linking` or `fix: preserve ignored blocks`. Keep commits focused. Pull requests should explain the user-visible behavior, list verification performed, link relevant issues, and include screenshots or a short recording for UI changes. Call out changes to Logseq selectors or persisted settings because they carry compatibility and migration risk.

## Agent skills

### Issue tracker

Issues and specs are tracked in GitHub Issues for `shangjihao/logseq-linker`. See `docs/agents/issue-tracker.md`.

### Triage labels

Use the five canonical triage labels without overrides. See `docs/agents/triage-labels.md`.

### Domain docs

This is a single-context repository with a root `CONTEXT.md` and system-wide ADRs under `docs/adr/`. See `docs/agents/domain.md`.
