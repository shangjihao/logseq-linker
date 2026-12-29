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
  action?: "link";
}

export interface ReferenceOccurrence {
  start: number;
  end: number;
  text: string;
}

export interface ReferenceReviewResult {
  state: "pending" | "excluded";
  occurrences: ReferenceOccurrence[];
  mutation:
    | {
        blockUuid: string;
        content: string;
      }
    | undefined;
  transition:
    | {
        from: "pending";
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

interface ProtectedRange {
  start: number;
  end: number;
}

const PROTECTED_MARKDOWN_PATTERNS: RegExp[] = [
  /```[\s\S]*?(?:```|$)/g,
  /`[^`\n]*`/g,
  /\[\[[^\n]*?(?:\]\]|$)/gm,
  /!?\[[^\]\n]*\]\([^)\n]*\)/g,
  /\(\([^)\n]*\)\)/g,
  /\{\{[\s\S]*?\}\}/g,
  /<[^>\n]+>/g,
  /\b(?:https?:\/\/|www\.)[^\s)>\]]+/gi,
  /(^|\s)#[^\s#]+/g,
  /^[ \t]*[^:\n]+::[^\n]*$/gm,
  /(^|\n)[ \t]*(?:>[ \t]?)+/g,
  /\[![^\]\n]*\]/g,
];

function findProtectedRanges(content: string): ProtectedRange[] {
  const ranges: ProtectedRange[] = [];

  for (const pattern of PROTECTED_MARKDOWN_PATTERNS) {
    pattern.lastIndex = 0;
    let match: RegExpExecArray | null;
    while ((match = pattern.exec(content)) !== null) {
      if (match[0].length === 0) {
        pattern.lastIndex += 1;
        continue;
      }
      ranges.push({
        start: match.index,
        end: match.index + match[0].length,
      });
    }
  }

  ranges.sort((a, b) => a.start - b.start);

  const merged: ProtectedRange[] = [];
  for (const range of ranges) {
    const previous = merged[merged.length - 1];
    if (previous && range.start <= previous.end) {
      previous.end = Math.max(previous.end, range.end);
    } else {
      merged.push({ ...range });
    }
  }

  return merged;
}

function isWithinProtectedRange(
  start: number,
  end: number,
  ranges: ProtectedRange[]
): boolean {
  return ranges.some((range) => start < range.end && end > range.start);
}

export function reviewReference(
  input: ReviewReferenceInput
): ReferenceReviewResult {
  const pattern = new RegExp(escapeRegExp(input.target.canonicalName), "giu");
  const protectedRanges =
    input.block.format === "markdown"
      ? findProtectedRanges(input.block.content)
      : undefined;
  const occurrences = protectedRanges
    ? Array.from(input.block.content.matchAll(pattern), (match) => ({
        start: match.index!,
        end: match.index! + match[0].length,
        text: match[0],
      })).filter(
        (occurrence) =>
          !isWithinProtectedRange(
            occurrence.start,
            occurrence.end,
            protectedRanges
          ) &&
          hasSimpleTokenBoundaries(
            input.block.content,
            input.target.canonicalName,
            occurrence.start,
            occurrence.end
          )
      )
    : [];

  const state = occurrences.length === 0 ? "excluded" : "pending";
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
