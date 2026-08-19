# Issue tracker: GitHub

Issues and specs for this repo live as GitHub issues in `shangjihao/logseq-linker`. Use the `gh` CLI for all operations.

## Conventions

- Create: `gh issue create --title "..." --body "..."`
- Read: `gh issue view <number> --comments`
- List: `gh issue list` with appropriate state and label filters
- Comment: `gh issue comment <number> --body "..."`
- Apply or remove labels with `gh issue edit`
- Close with `gh issue close`

Infer the repository from the current clone and its Git remote.

## Pull requests as a triage surface

**PRs as a request surface: no.**

## Skill operations

- When a skill says “publish to the issue tracker,” create a GitHub issue.
- When a skill says “fetch the relevant ticket,” read the corresponding GitHub issue and its comments.
- When a skill specifies a canonical triage role, resolve it through `docs/agents/triage-labels.md`.

## Wayfinding

- A map is one GitHub issue labelled `wayfinder:map`.
- Child tickets are GitHub sub-issues where supported; otherwise link them through a task list and `Part of #<map>`.
- Record blocking relationships with native GitHub issue dependencies where supported; otherwise use a `Blocked by:` line.
- Claim work by assigning the issue to the current user.
- Resolve work by posting the answer, closing the issue, and updating the map’s decisions.
