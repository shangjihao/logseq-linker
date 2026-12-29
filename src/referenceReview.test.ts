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

  it("links a plain mention in a blockquote that also contains existing links", () => {
    const result = reviewReference({
      target: {
        uuid: "page-1",
        canonicalName: "文明之光",
        aliases: [],
      },
      block: {
        uuid: "block-1",
        content:
          "> [!note] 主要想读的书\n> 1 讲历史和规律的：[[📚浪潮之巅]] 必读，文明之光、全球科技通史也值得读\n> 2 人生方法论类的书：读 [[📚态度]] 就行了",
        format: "markdown",
      },
      action: "link",
    });

    expect(result).toMatchObject({
      state: "pending",
      mutation: {
        blockUuid: "block-1",
        content:
          "> [!note] 主要想读的书\n> 1 讲历史和规律的：[[📚浪潮之巅]] 必读，[[文明之光]]、全球科技通史也值得读\n> 2 人生方法论类的书：读 [[📚态度]] 就行了",
      },
      transition: {
        from: "pending",
        to: "linked",
      },
    });
  });

  it("links prose mentions while leaving code and URLs untouched", () => {
    const result = reviewReference({
      target: {
        uuid: "page-1",
        canonicalName: "Java",
        aliases: [],
      },
      block: {
        uuid: "block-1",
        content: "Run `Java` and visit https://example.com/Java then Java",
        format: "markdown",
      },
      action: "link",
    });

    expect(result.mutation?.content).toBe(
      "Run `Java` and visit https://example.com/Java then [[Java]]"
    );
  });

  it("links a mention inside emphasis markup", () => {
    const result = reviewReference({
      target: {
        uuid: "page-1",
        canonicalName: "Java",
        aliases: [],
      },
      block: {
        uuid: "block-1",
        content: "**Java** is *Java* and ~~Java~~",
        format: "markdown",
      },
      action: "link",
    });

    expect(result.mutation?.content).toBe(
      "**[[Java]]** is *[[Java]]* and ~~[[Java]]~~"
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
      action: "link",
    });

    expect(result).toMatchObject({
      state: "excluded",
      occurrences: [],
      mutation: undefined,
      transition: undefined,
    });
  });

  it("links plain-text mentions inside a blockquote callout that contains other wiki links", () => {
    const content = [
      "> [!note] 吴军给我的主要启发",
      "> 1 吴军看待科技、历史的角度是很值得学习的，因为他在科技行业长期实践，站得高看得远（[[📚浪潮之巅]]、文明之光这些书很值得读）",
      "> 2 吴军对于人生的观点则可以视为向高知人群学习，发现高知人群也不是脑后长眼，很多判断也是和我们这些普通人是类似的，而且他接触的一些高层次人士的认知也就那样，这就更加激励我们去加倍学习（[[📚态度]]、[[📚见识]] 这些书）",
    ].join("\n");

    const result = reviewReference({
      target: {
        uuid: "page-2",
        canonicalName: "文明之光",
        aliases: [],
      },
      block: {
        uuid: "block-2",
        content,
        format: "markdown",
      },
      action: "link",
    });

    expect(result).toMatchObject({
      state: "pending",
      mutation: {
        blockUuid: "block-2",
        content: content.replace("文明之光", "[[文明之光]]"),
      },
      transition: {
        from: "pending",
        to: "linked",
      },
    });
  });

  it("links plain-text mentions while skipping protected Markdown constructs in the same block", () => {
    const content = [
      "tags:: Java",
      "> [!Java] heading",
      "Check `Java`, [Java](https://Java.example.com), https://Java.dev, {{embed Java}}, <Java>, #Java, [[Java]] and **Java** with Java",
      "```ts",
      "const lang = 'Java';",
      "```",
    ].join("\n");

    const result = reviewReference({
      target: {
        uuid: "page-1",
        canonicalName: "Java",
        aliases: [],
      },
      block: {
        uuid: "block-3",
        content,
        format: "markdown",
      },
      action: "link",
    });

    expect(result.mutation?.content).toBe(
      [
        "tags:: Java",
        "> [!Java] heading",
        "Check `Java`, [Java](https://Java.example.com), https://Java.dev, {{embed Java}}, <Java>, #Java, [[Java]] and **[[Java]]** with [[Java]]",
        "```ts",
        "const lang = 'Java';",
        "```",
      ].join("\n")
    );
  });
});
