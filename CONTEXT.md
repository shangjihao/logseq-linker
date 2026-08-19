# Reference Review

Reference Review helps a person decide whether a block that mentions a page should explicitly link to that page. Its purpose is to keep only undecided references in the review queue.

## Language

**Reference Target**:
The stable identity of the page a block may refer to, including every alias that denotes that page. Renaming the page or changing its aliases does not create a new Reference Target.
_Avoid_: Matched name, search term

**Reference Candidate**:
The relationship between one block and one Reference Target, regardless of how many times the page name or its aliases occur in that block.
_Avoid_: Match, occurrence

**Pending Reference**:
A Reference Candidate that has not yet been linked or ignored and therefore remains in the review queue.
_Avoid_: New reference, unlinked block

**Linked Reference**:
A Reference Candidate whose block contains at least one explicit link to its Reference Target, even if other occurrences remain plain text.
_Avoid_: Processed reference

**Ignored Reference**:
A reviewed Reference Candidate that intentionally remains without a link and stays outside the review queue until restored.
_Avoid_: Hidden reference, dismissed reference

**Review Queue**:
The Pending References for one Reference Target in the current graph.
_Avoid_: Unlinked References, inbox
