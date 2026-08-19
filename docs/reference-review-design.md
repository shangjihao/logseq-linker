# Reference Review Design

Status: accepted

Tracking issue: https://github.com/shangjihao/logseq-linker/issues/1

## Goal

Turn a page's unlinked references into a review queue. A person decides once whether each block should link to the page, so future reviews contain only undecided references rather than the same intentionally unlinked blocks.

## Product model

- A Reference Target is one page together with all aliases that currently denote it.
- A Reference Candidate is one `(Reference Target, block)` pair, regardless of how many matching occurrences the block contains.
- A Candidate is Linked when its block contains at least one explicit link to the target. Remaining plain occurrences do not create a second Pending Candidate.
- A Candidate is Ignored only after an explicit Ignore action. Ignore persists across block edits until the person links or unignores it.
- Every existing eligible unlinked reference is Pending when the plugin first starts managing a graph. There is no automatic baseline or bulk action.

## State transitions

| From | Action | To |
| --- | --- | --- |
| Pending | Link | Linked |
| Pending | Ignore | Ignored |
| Ignored | Link | Linked |
| Ignored | Unignore | Pending |
| Linked | Unlink | Ignored |

When a person manually creates an explicit link outside the plugin, any prior Ignore decision is cleared. If they later remove that link manually, the Candidate becomes Pending rather than returning to Ignored.

## Candidate detection

- Operate only on the main page's reference sections, not the sidebar or embedded pages.
- Support Logseq Desktop, File graphs, and Markdown blocks in the first version.
- Process ordinary prose in paragraphs, headings, bold, italic, and strikethrough content.
- Exclude the entire property line, plus code, URLs, existing links, tags, queries, macros, embeds, HTML, and link destinations.
- Match Latin letters and numbers only at token boundaries, so `Java` does not match `JavaScript` and `AI` does not match `OpenAI`.
- Allow complete CJK names within continuous CJK text, so `人工智能` can match `人工智能应用`.
- Page and block UUIDs are required. If either stable identity is unavailable, expose no action and record diagnostics rather than falling back to mutable names or content.
- A button affects only its exact block, never displayed child blocks.

## Link behavior

- Link every eligible occurrence of the current page name and its aliases in the selected block.
- Preserve the occurrence's spelling and case.
- Write a canonical-name match as `[[Canonical Page]]`.
- Write a current alias match as `[[Alias]]`. Revalidate that the alias still belongs to the Reference Target immediately before updating; abort if it no longer does.
- Do not modify property lines or excluded Markdown structures.

## Unlink behavior

- Unlink every explicit reference to the Reference Target in the selected block.
- Convert `[[Page]]` or `[[Alias]]` to its visible plain text.
- Delete an entire `#Page` or `#[[Page Name]]` tag token instead of retaining its name as plain text.
- Repair only adjacent whitespace created by tag deletion while retaining sentence punctuation: `See #Project.` becomes `See.`.
- If the tag was the block's only content, leave an empty block; never delete the block or its children.
- A successful plugin Unlink records the Candidate as Ignored.

## Ignore persistence

- Store ignored Candidate records by Reference Target UUID and block UUID.
- Page renames and alias changes preserve Ignore decisions. Deleting and recreating a same-named page creates a new Reference Target and does not inherit them.
- Store state in a single versioned `logseq/linker-state.json` within the graph. The file is intended to be Git tracked and contains identities and state metadata, not block text.
- State belongs to the graph and survives backup, movement, plugin uninstall, and reinstall.
- Concurrent multi-device editing and semantic conflict resolution are out of scope.
- Clean up a record only after confirming that its page or block no longer exists. Retain temporarily unreadable records, but omit them from the visible list and count until readable again.
- Back up and automatically migrate recognized older schemas. For corrupt files or unknown newer schemas, fail open: hide nothing, retain the original file, and report the error.
- `Reset Linker State` clears all Ignore decisions for the current graph after confirmation, changing them to Pending without modifying block content.

## Reference UI

- Present three peer sections on the main page: Linked References, Unlinked References, and Ignored References.
- Ignored References is independently foldable, defaults to collapsed on every page visit, and displays its count of currently readable valid records. Hide the section when the count is zero.
- Preserve Logseq's native source-page grouping and ordering in both Pending and Ignored lists.
- Pending rows expose `Link` and `Ignore`; Linked rows expose `Unlink`; Ignored rows expose `Link` and `Unignore`.
- Render every readable Ignored Reference, even if its native Unlinked DOM row was not loaded.
- Use English UI labels in the first version.
- Do not provide Link All, Ignore All, an automatic initial baseline, or plugin-specific undo.

## Safety and feedback

- Routine actions execute with one click and do not ask for confirmation. Failures leave content and review state unchanged and show an error.
- Refuse to operate on a block that is actively being edited.
- Immediately before Link or Unlink, reread and reparse the block. If the resulting action differs from what the rendered button represented, abort and refresh instead of modifying unseen content.
- Commit content and Ignore state before moving the row in the UI. Never display a successful transition before persistence succeeds.
- Rely on Logseq's native undo for block-content edits; Ignore and Unignore are explicit inverse state actions.

## Explicitly out of scope for the first version

- DB graphs
- Org-mode blocks
- Logseq Mobile
- Sidebar and embedded-page reference sections
- Property lines
- Bulk review actions
- Multi-device concurrent state merging
- Localization beyond English
