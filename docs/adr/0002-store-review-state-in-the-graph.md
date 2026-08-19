# Store reference review state in the graph

Persist ignored-reference decisions in a single versioned `logseq/linker-state.json` file so the state is backed up, Git-trackable, and scoped with its graph. Prefer this graph-owned file over device-local plugin settings or metadata embedded in blocks; concurrent multi-device writes and semantic conflict resolution are intentionally unsupported.
