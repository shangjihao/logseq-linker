import { describe, expect, it } from "vitest";
import {
  collectBlockContentElements,
  createLinkedReferencesController,
  resolveUnlinkButtonHost,
  type BlockElementLike,
  type LinkedContainerLike,
  type MutationNodeLike,
  type MutationObserverLike,
  type MutationRecordLike,
} from "./linkedReferences";

interface FakeBlock extends BlockElementLike {
  readonly id: string;
  isConnected: boolean;
  readonly nodeType: number;
  matches(selector: string): boolean;
  querySelectorAll(selector: string): ArrayLike<FakeBlock>;
}

function createFakeBlock(id: string, isConnected = true): FakeBlock {
  const block: FakeBlock = {
    id,
    isConnected,
    nodeType: 1,
    matches: (selector: string) => selector === ".block-content",
    querySelectorAll: () => [],
  };
  return block;
}

function createFakeContainer(blocks: FakeBlock[], isConnected = true) {
  const container: LinkedContainerLike<FakeBlock> & {
    blocks: FakeBlock[];
    isConnected: boolean;
  } = {
    blocks,
    isConnected,
    querySelectorAll: (selector: string) =>
      selector === ".block-content" ? container.blocks : [],
  };
  return container;
}

class FakeMutationObserver implements MutationObserverLike {
  target: unknown = null;
  disconnected = false;
  constructor(
    private readonly callback: (
      mutations: MutationRecordLike<FakeBlock>[]
    ) => void
  ) {}

  observe(target: unknown): void {
    this.target = target;
    this.disconnected = false;
  }

  disconnect(): void {
    this.target = null;
    this.disconnected = true;
  }

  emit(mutations: MutationRecordLike<FakeBlock>[]): void {
    if (this.disconnected || !this.target) return;
    this.callback(mutations);
  }
}

describe("Linked References Controller", () => {
  it("processes already-rendered blocks immediately when entering a page", () => {
    const blockA = createFakeBlock("block-a");
    const blockB = createFakeBlock("block-b");
    const container = createFakeContainer([blockA, blockB]);
    const watchRoot = { name: "main-content-container" };
    const processedBatches: FakeBlock[][] = [];

    const controller = createLinkedReferencesController({
      findContainer: () => container,
      getWatchRoot: () => watchRoot,
      processBlocks: (blocks: FakeBlock[]) => {
        processedBatches.push(blocks);
      },
      createObserver: (cb) => new FakeMutationObserver(cb),
    });

    controller.start();

    expect(processedBatches).toEqual([[blockA, blockB]]);
  });

  it("attaches and scans existing blocks when linked references mount after start", () => {
    const watchRoot = { name: "main-content-container" };
    const observers: FakeMutationObserver[] = [];
    const processedBatches: FakeBlock[][] = [];
    let container: ReturnType<typeof createFakeContainer> | null = null;

    const controller = createLinkedReferencesController({
      findContainer: () => container,
      getWatchRoot: () => watchRoot,
      processBlocks: (blocks: FakeBlock[]) => {
        processedBatches.push(blocks);
      },
      createObserver: (cb) => {
        const observer = new FakeMutationObserver(cb);
        observers.push(observer);
        return observer;
      },
    });

    controller.start();
    expect(processedBatches).toEqual([]);

    const blockA = createFakeBlock("block-a");
    container = createFakeContainer([blockA]);
    const rootObserver = observers.find((obs) => obs.target === watchRoot);
    expect(rootObserver).toBeDefined();

    rootObserver!.emit([{ addedNodes: [] }]);

    expect(processedBatches).toEqual([[blockA]]);
  });

  it("re-attaches and scans when the linked references container is replaced on navigation", () => {
    const watchRoot = { name: "main-content-container" };
    const observers: FakeMutationObserver[] = [];
    const processedBatches: FakeBlock[][] = [];
    const oldBlock = createFakeBlock("old-block");
    const oldContainer = createFakeContainer([oldBlock]);
    let currentContainer = oldContainer;

    const controller = createLinkedReferencesController({
      findContainer: () => currentContainer,
      getWatchRoot: () => watchRoot,
      processBlocks: (blocks: FakeBlock[]) => {
        processedBatches.push(blocks);
      },
      createObserver: (cb) => {
        const observer = new FakeMutationObserver(cb);
        observers.push(observer);
        return observer;
      },
    });

    controller.start();
    expect(processedBatches).toEqual([[oldBlock]]);

    const newBlock = createFakeBlock("new-block");
    oldContainer.isConnected = false;
    currentContainer = createFakeContainer([newBlock]);

    const rootObserver = observers.find((obs) => obs.target === watchRoot);
    rootObserver!.emit([{ addedNodes: [] }]);

    expect(processedBatches).toEqual([[oldBlock], [newBlock]]);

    const linkedObserver = observers.find((obs) => obs !== rootObserver);
    expect(linkedObserver?.target).toBe(currentContainer);
  });

  it("collects direct .block-content nodes and descendant blocks across all addedNodes", () => {
    const directBlock = createFakeBlock("direct");
    const nestedBlockA = createFakeBlock("nested-a");
    const nestedBlockB = createFakeBlock("nested-b");
    const textNode: MutationNodeLike<FakeBlock> = { nodeType: 3 };
    const wrapperNode: MutationNodeLike<FakeBlock> = {
      nodeType: 1,
      matches: () => false,
      querySelectorAll: (selector) =>
        selector === ".block-content" ? [nestedBlockA, nestedBlockB] : [],
    };

    const collected = collectBlockContentElements([
      { addedNodes: [textNode, directBlock, wrapperNode, directBlock] },
    ]);

    expect(collected).toEqual([directBlock, nestedBlockA, nestedBlockB]);
  });

  it("processes dynamically inserted blocks inside the observed container", () => {
    const watchRoot = { name: "main-content-container" };
    const observers: FakeMutationObserver[] = [];
    const processedBatches: FakeBlock[][] = [];
    const container = createFakeContainer([]);

    const controller = createLinkedReferencesController({
      findContainer: () => container,
      getWatchRoot: () => watchRoot,
      processBlocks: (blocks: FakeBlock[]) => {
        processedBatches.push(blocks);
      },
      createObserver: (cb) => {
        const observer = new FakeMutationObserver(cb);
        observers.push(observer);
        return observer;
      },
    });

    controller.start();
    expect(processedBatches).toEqual([]);

    const editedBlock = createFakeBlock("edited-block");
    const linkedObserver = observers.find((obs) => obs.target === container);
    expect(linkedObserver).toBeDefined();

    linkedObserver!.emit([{ addedNodes: [editedBlock] }]);

    expect(processedBatches).toEqual([[editedBlock]]);
  });

  it("disconnects observers and stops reacting on dispose", () => {
    const watchRoot = { name: "main-content-container" };
    const observers: FakeMutationObserver[] = [];
    const processedBatches: FakeBlock[][] = [];
    const container = createFakeContainer([]);

    const controller = createLinkedReferencesController({
      findContainer: () => container,
      getWatchRoot: () => watchRoot,
      processBlocks: (blocks: FakeBlock[]) => {
        processedBatches.push(blocks);
      },
      createObserver: (cb) => {
        const observer = new FakeMutationObserver(cb);
        observers.push(observer);
        return observer;
      },
    });

    controller.start();
    controller.dispose();

    expect(observers.every((obs) => obs.disconnected)).toBe(true);
  });
});

describe("resolveUnlinkButtonHost", () => {
  it("selects the first content element outside .block-properties for normal blocks", () => {
    const inlineBody = {
      id: "body-inline",
      closest: () => null,
    };
    const propertyInline = {
      id: "prop-inline",
      closest: (selector: string) =>
        selector === ".block-properties" ? {} : null,
    };
    const blockEl = {
      id: "block-content",
      querySelectorAll: () => [inlineBody, propertyInline],
    };

    expect(
      resolveUnlinkButtonHost(blockEl, ".inline, .is-paragraph")
    ).toEqual({
      host: inlineBody,
      isPropertyHost: false,
    });
  });

  it("skips .inline inside .block-properties and falls back to blockEl for properties-only blocks", () => {
    const tagsValueInline = {
      id: "tags-value-inline",
      closest: (selector: string) =>
        selector === ".block-properties" ? {} : null,
    };
    const mandarinValueInline = {
      id: "mandarin-value-inline",
      closest: (selector: string) =>
        selector === ".block-properties" ? {} : null,
    };
    const blockEl = {
      id: "block-content",
      querySelectorAll: () => [tagsValueInline, mandarinValueInline],
    };

    expect(
      resolveUnlinkButtonHost(blockEl, ".inline, .is-paragraph")
    ).toEqual({
      host: blockEl,
      isPropertyHost: true,
    });
  });

  it("selects the non-property content element even when a property element appears first", () => {
    const propertyInline = {
      id: "prop-inline",
      closest: (selector: string) =>
        selector === ".block-properties" ? {} : null,
    };
    const inlineBody = {
      id: "body-inline",
      closest: () => null,
    };
    const blockEl = {
      id: "block-content",
      querySelectorAll: () => [propertyInline, inlineBody],
    };

    expect(
      resolveUnlinkButtonHost(blockEl, ".inline, .is-paragraph")
    ).toEqual({
      host: inlineBody,
      isPropertyHost: false,
    });
  });
});
