export interface ReferenceTarget {
  uuid: string;
  canonicalName: string;
  aliases: string[];
}

export interface ReferenceBlock {
  uuid: string;
  content: string;
  format: "markdown" | "org";
}

export interface ReviewReferenceInput {
  target: ReferenceTarget;
  block: ReferenceBlock;
  ignored: boolean;
  action?: "link";
}

export interface ReferenceOccurrence {
  start: number;
  end: number;
  text: string;
}

export interface ReferenceReviewResult {
  state: "pending" | "ignored" | "excluded";
  occurrences: ReferenceOccurrence[];
  mutation:
    | {
        blockUuid: string;
        content: string;
      }
    | undefined;
  transition:
    | {
        from: "pending" | "ignored";
        to: "linked";
      }
    | undefined;
  diagnostics: string[];
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export function reviewReference(
  input: ReviewReferenceInput
): ReferenceReviewResult {
  const pattern = new RegExp(escapeRegExp(input.target.canonicalName), "giu");
  const occurrences = Array.from(input.block.content.matchAll(pattern), (match) => ({
    start: match.index!,
    end: match.index! + match[0].length,
    text: match[0],
  }));

  const state =
    occurrences.length === 0
      ? "excluded"
      : input.ignored
      ? "ignored"
      : "pending";
  const shouldLink = state !== "excluded" && input.action === "link";
  const linkedContent = shouldLink
    ? [...occurrences].reverse().reduce((content, occurrence) => {
        return (
          content.slice(0, occurrence.start) +
          `[[${occurrence.text}]]` +
          content.slice(occurrence.end)
        );
      }, input.block.content)
    : undefined;

  return {
    state,
    occurrences,
    mutation: linkedContent
      ? {
          blockUuid: input.block.uuid,
          content: linkedContent,
        }
      : undefined,
    transition: shouldLink
      ? {
          from: state,
          to: "linked",
        }
      : undefined,
    diagnostics: [],
  };
}
