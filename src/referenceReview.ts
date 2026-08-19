import { escapeRegExp } from "./utils";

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

function isLatinLetterOrNumber(value: string | undefined): boolean {
  return value !== undefined && /[A-Za-z0-9]/.test(value);
}

function hasSimpleTokenBoundaries(
  content: string,
  canonicalName: string,
  start: number,
  end: number
): boolean {
  const needsStartBoundary = isLatinLetterOrNumber(canonicalName[0]);
  const needsEndBoundary = isLatinLetterOrNumber(
    canonicalName[canonicalName.length - 1]
  );

  return !(
    (needsStartBoundary && isLatinLetterOrNumber(content[start - 1])) ||
    (needsEndBoundary && isLatinLetterOrNumber(content[end]))
  );
}

function isSimpleMarkdownProse(block: ReferenceBlock): boolean {
  if (block.format !== "markdown") return false;

  return !/(^|\n)\s*[^:\n]+::|`|\[\[|\]\]|\[[^\]\n]*\]\(|https?:\/\/|www\.|\{\{|\}\}|<[^>\n]+>|(^|\s)#\S|[*_~]/imu.test(
    block.content
  );
}

export function reviewReference(
  input: ReviewReferenceInput
): ReferenceReviewResult {
  const pattern = new RegExp(escapeRegExp(input.target.canonicalName), "giu");
  const occurrences = isSimpleMarkdownProse(input.block)
    ? Array.from(input.block.content.matchAll(pattern), (match) => ({
        start: match.index!,
        end: match.index! + match[0].length,
        text: match[0],
      })).filter((occurrence) =>
        hasSimpleTokenBoundaries(
          input.block.content,
          input.target.canonicalName,
          occurrence.start,
          occurrence.end
        )
      )
    : [];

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
