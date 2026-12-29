import { describe, expect, it } from "vitest";
import { unlinkContent } from "./unlinkContent";

describe("unlinkContent", () => {
  describe("wiki links", () => {
    it("removes brackets from [[name]] while keeping text", () => {
      expect(unlinkContent("Learn [[Lua]] today", ["lua"])).toBe(
        "Learn Lua today"
      );
    });
  });

  describe("hashtags", () => {
    it("removes #name completely in the middle of text without double spaces", () => {
      expect(unlinkContent("Learn #Lua today", ["lua"])).toBe("Learn today");
    });

    it("removes trailing #name and its preceding space", () => {
      expect(unlinkContent("Learn Lua #Lua", ["lua"])).toBe("Learn Lua");
    });

    it("removes leading #name and its following space", () => {
      expect(unlinkContent("#Lua is fast", ["lua"])).toBe("is fast");
    });

    it("removes standalone #name", () => {
      expect(unlinkContent("#Lua", ["lua"])).toBe("");
    });

    it("removes #[[Page Name]] completely", () => {
      expect(
        unlinkContent("Notes on #[[Programming Languages]] today", [
          "programming languages",
        ])
      ).toBe("Notes on today");
    });

    it("preserves punctuation after removed #name", () => {
      expect(unlinkContent("Great language #Lua.", ["lua"])).toBe(
        "Great language."
      );
    });

    it("does not remove #name inside a URL fragment", () => {
      expect(
        unlinkContent("See https://example.com#lua for details", ["lua"])
      ).toBe("See https://example.com#lua for details");
    });

    it("preserves newlines in multiline blocks", () => {
      expect(unlinkContent("Line 1 #Lua\nLine 2", ["lua"])).toBe(
        "Line 1\nLine 2"
      );
    });
  });

  describe("property unlink", () => {
    it("removes matching bracketed item from tags:: property list", () => {
      expect(unlinkContent("tags:: [[A]], [[B]]", ["a"])).toBe("tags:: [[B]]");
    });

    it("removes second matching bracketed item from tags:: property list", () => {
      expect(unlinkContent("tags:: [[A]], [[B]]", ["b"])).toBe("tags:: [[A]]");
    });

    it("removes middle item from tags:: property list", () => {
      expect(unlinkContent("tags:: [[A]], [[B]], [[C]]", ["b"])).toBe(
        "tags:: [[A]], [[C]]"
      );
    });

    it("removes the entire tags:: property when last item is unlinked", () => {
      expect(unlinkContent("tags:: [[A]]", ["a"])).toBe("");
    });

    it("removes bare page name from tags:: property", () => {
      expect(
        unlinkContent("tags:: Programming Languages, Instructions", [
          "programming languages",
        ])
      ).toBe("tags:: Instructions");
    });

    it("removes the entire tags:: property when last bare item is unlinked", () => {
      expect(
        unlinkContent("tags:: Programming Languages", ["programming languages"])
      ).toBe("");
    });

    it("removes #tag item from tags:: property", () => {
      expect(unlinkContent("tags:: #A, #B", ["a"])).toBe("tags:: #B");
      expect(unlinkContent("tags:: #[[A]]", ["a"])).toBe("");
    });

    it("removes tags:: line cleanly while preserving other property lines", () => {
      expect(
        unlinkContent("tags:: [[A]]\nmandarin:: 汇编语言", ["a"])
      ).toBe("mandarin:: 汇编语言");
      expect(
        unlinkContent("mandarin:: 汇编语言\ntags:: [[A]]", ["a"])
      ).toBe("mandarin:: 汇编语言");
    });

    it("removes matching bracketed item from other properties too", () => {
      expect(unlinkContent("related:: [[A]], [[B]]", ["a"])).toBe(
        "related:: [[B]]"
      );
      expect(unlinkContent("related:: [[A]]", ["a"])).toBe("");
    });

    it("falls back to inline unlink for prose inside a property value", () => {
      expect(unlinkContent("summary:: About [[A]] and #A", ["a"])).toBe(
        "summary:: About A and"
      );
    });

    it("does not remove bare text from non-tags properties", () => {
      expect(unlinkContent("title:: A", ["a"])).toBe("title:: A");
    });
  });
});
