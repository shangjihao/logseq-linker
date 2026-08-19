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
});
