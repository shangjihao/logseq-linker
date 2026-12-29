# Domain Docs

This repository uses a single domain context.

## Before exploring

Read:

- `CONTEXT.md` for canonical domain vocabulary
- Relevant ADRs under `docs/adr/`

If either is absent, proceed silently. Domain documentation is created lazily when terminology or durable decisions are resolved.

## Layout

```text
/
├── CONTEXT.md
├── docs/
│   └── adr/
└── src/
```

## Vocabulary

Use terms exactly as defined in `CONTEXT.md`, including in issue titles, specifications, implementation plans, and test names. Avoid synonyms that the glossary explicitly rejects.

If required terminology is missing, reconsider whether a new concept is actually necessary or raise it through domain modeling.

## ADRs

Before proposing or implementing a change, read ADRs relevant to that area. Surface any contradiction explicitly instead of silently overriding an existing decision.
