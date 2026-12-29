# Reference Linking

Reference Linking helps a person convert plain-text mentions of a page into explicit links and remove explicit links when they are no longer wanted.

## Language

**Reference Target**:
The stable identity of the page a block may refer to, including every alias that denotes that page. Renaming the page or changing its aliases does not create a new Reference Target.
_Avoid_: Matched name, search term

**Reference Candidate**:
The relationship between one block and one Reference Target, regardless of how many times the page name or its aliases occur in that block.
_Avoid_: Match, occurrence

**Pending Reference**:
A Reference Candidate that has not yet been linked.
_Avoid_: New reference, unlinked block

**Linked Reference**:
A Reference Candidate whose block contains at least one explicit link to its Reference Target, even if other occurrences remain plain text.
_Avoid_: Processed reference
