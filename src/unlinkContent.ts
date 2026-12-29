import { escapeRegExp } from "./utils";

function splitPropertyItems(value: string): string[] {
  const items: string[] = [];
  let current = "";
  let bracketDepth = 0;

  for (let i = 0; i < value.length; i += 1) {
    const ch = value[i];
    if (ch === "[" && value[i + 1] === "[") {
      bracketDepth += 1;
      current += "[[";
      i += 1;
      continue;
    }
    if (ch === "]" && value[i + 1] === "]" && bracketDepth > 0) {
      bracketDepth -= 1;
      current += "]]";
      i += 1;
      continue;
    }
    if (ch === "," && bracketDepth === 0) {
      const trimmed = current.trim();
      if (trimmed) items.push(trimmed);
      current = "";
      continue;
    }
    current += ch;
  }

  const trimmed = current.trim();
  if (trimmed) items.push(trimmed);

  return items;
}

function isMatchingPropertyItem(
  item: string,
  normalizedNames: Set<string>,
  allowBareName: boolean
): boolean {
  const trimmed = item.trim();
  if (!trimmed) return false;

  if (trimmed.startsWith("#[[") && trimmed.endsWith("]]")) {
    return normalizedNames.has(trimmed.slice(3, -2).toLowerCase());
  }

  if (trimmed.startsWith("[[") && trimmed.endsWith("]]")) {
    return normalizedNames.has(trimmed.slice(2, -2).toLowerCase());
  }

  if (trimmed.startsWith("#")) {
    return normalizedNames.has(trimmed.slice(1).toLowerCase());
  }

  if (allowBareName) {
    return normalizedNames.has(trimmed.toLowerCase());
  }

  return false;
}

function removeHashtagMatch(
  _: string,
  leading: string,
  trailing: string
): string {
  return leading && trailing ? " " : "";
}

function unlinkInlineLine(line: string, sortedNames: string[]): string {
  let updated = line;

  for (const name of sortedNames) {
    const escaped = escapeRegExp(name);

    updated = updated.replace(
      new RegExp(`(^|[ \\t]+)#\\[\\[${escaped}\\]\\]([ \\t]*)`, "gi"),
      removeHashtagMatch
    );

    updated = updated.replace(
      new RegExp(
        `(^|[ \\t]+)#${escaped}(?=[ \\t]|$|[.,;:!?)])([ \\t]*)`,
        "gi"
      ),
      removeHashtagMatch
    );

    updated = updated.replace(
      new RegExp(`\\[\\[(${escaped})\\]\\]`, "gi"),
      "$1"
    );
  }

  return updated;
}

export function unlinkContent(content: string, pageNames: string[]): string {
  if (pageNames.length === 0) return content;

  const sortedNames = [...pageNames].sort((a, b) => b.length - a.length);
  const normalizedNames = new Set(
    sortedNames.map((name) => name.toLowerCase())
  );

  const lines = content.split("\n");
  const resultLines: string[] = [];

  for (const line of lines) {
    const propMatch = line.match(/^([ \t]*([^:\n]+)::)(.*)$/);
    if (propMatch) {
      const prefix = propMatch[1];
      const key = propMatch[2].trim().toLowerCase();
      const rawValue = propMatch[3];
      const allowBareName = key === "tags";
      const items = splitPropertyItems(rawValue);

      const hasMatchingItem = items.some((item) =>
        isMatchingPropertyItem(item, normalizedNames, allowBareName)
      );

      if (hasMatchingItem) {
        const remaining = items.filter(
          (item) =>
            !isMatchingPropertyItem(item, normalizedNames, allowBareName)
        );
        if (remaining.length > 0) {
          resultLines.push(`${prefix} ${remaining.join(", ")}`);
        }
        continue;
      }

      const trimmedValue = rawValue.trim();
      const updatedValue = unlinkInlineLine(trimmedValue, sortedNames);
      if (updatedValue === trimmedValue) {
        resultLines.push(line);
      } else {
        resultLines.push(updatedValue ? `${prefix} ${updatedValue}` : prefix);
      }
      continue;
    }

    resultLines.push(unlinkInlineLine(line, sortedNames));
  }

  return resultLines.join("\n");
}
