import { describe, expect, it } from "vitest";
import { reviewReference } from "./referenceReview";

describe("Reference Review", () => {
  it("classifies a canonical page-name mention as a Pending Reference", () => {
    const result = reviewReference({
      target: {
        uuid: "page-1",
        canonicalName: "Artificial Intelligence",
        aliases: [],
      },
      block: {
        uuid: "block-1",
        content: "Study Artificial Intelligence today",
        format: "markdown",
      },
      ignored: false,
    });

    expect(result).toEqual({
      state: "pending",
      occurrences: [
        {
          start: 6,
          end: 29,
          text: "Artificial Intelligence",
        },
      ],
      mutation: undefined,
      transition: undefined,
      diagnostics: [],
    });
  });

  it("links every canonical occurrence and proposes a Linked transition", () => {
    const result = reviewReference({
      target: {
        uuid: "page-1",
        canonicalName: "Artificial Intelligence",
        aliases: [],
      },
      block: {
        uuid: "block-1",
        content:
          "Artificial Intelligence meets artificial intelligence today",
        format: "markdown",
      },
      ignored: false,
      action: "link",
    });

    expect(result).toMatchObject({
      state: "pending",
      mutation: {
        blockUuid: "block-1",
        content:
          "[[Artificial Intelligence]] meets [[artificial intelligence]] today",
      },
      transition: {
        from: "pending",
        to: "linked",
      },
      diagnostics: [],
    });
  });

  it("links an Ignored Reference with the correct state transition", () => {
    const result = reviewReference({
      target: {
        uuid: "page-1",
        canonicalName: "Artificial Intelligence",
        aliases: [],
      },
      block: {
        uuid: "block-1",
        content: "Study Artificial Intelligence today",
        format: "markdown",
      },
      ignored: true,
      action: "link",
    });

    expect(result).toMatchObject({
      state: "ignored",
      mutation: {
        blockUuid: "block-1",
        content: "Study [[Artificial Intelligence]] today",
      },
      transition: {
        from: "ignored",
        to: "linked",
      },
    });
  });

  it("does not classify a canonical name inside a larger Latin token", () => {
    const result = reviewReference({
      target: {
        uuid: "page-1",
        canonicalName: "Java",
        aliases: [],
      },
      block: {
        uuid: "block-1",
        content: "JavaScript is not the Java page",
        format: "markdown",
      },
      ignored: false,
      action: "link",
    });

    expect(result.occurrences).toEqual([
      {
        start: 22,
        end: 26,
        text: "Java",
      },
    ]);
    expect(result.mutation?.content).toBe(
      "JavaScript is not the [[Java]] page"
    );
  });

  it("does not classify an existing page link as plain text", () => {
    const result = reviewReference({
      target: {
        uuid: "page-1",
        canonicalName: "Java",
        aliases: [],
      },
      block: {
        uuid: "block-1",
        content: "Already linked to [[Java]]",
        format: "markdown",
      },
      ignored: false,
      action: "link",
    });

    expect(result).toMatchObject({
      state: "excluded",
      occurrences: [],
      mutation: undefined,
      transition: undefined,
    });
  });
});
