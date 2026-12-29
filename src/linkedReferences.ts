const BLOCK_CONTENT_SELECTOR = ".block-content";
const BLOCK_PROPERTIES_SELECTOR = ".block-properties";
const OBSERVER_CONFIG: MutationObserverInit = {
  childList: true,
  subtree: true,
};

export interface UnlinkContentCandidateLike {
  closest(selector: string): unknown;
}

export interface UnlinkBlockHostLike<
  TCandidate extends UnlinkContentCandidateLike = UnlinkContentCandidateLike
> {
  querySelectorAll(selector: string): ArrayLike<TCandidate>;
}

export type UnlinkButtonHostResolution<TBlock, TCandidate> =
  | {
      host: TCandidate;
      isPropertyHost: false;
    }
  | {
      host: TBlock;
      isPropertyHost: true;
    };

export function resolveUnlinkButtonHost<
  TBlock extends UnlinkBlockHostLike<TCandidate>,
  TCandidate extends UnlinkContentCandidateLike
>(
  blockEl: TBlock,
  contentSelector: string
): UnlinkButtonHostResolution<TBlock, TCandidate> {
  const candidates = blockEl.querySelectorAll(contentSelector);
  for (let i = 0; i < candidates.length; i += 1) {
    const candidate = candidates[i];
    if (!candidate.closest(BLOCK_PROPERTIES_SELECTOR)) {
      return {
        host: candidate,
        isPropertyHost: false,
      };
    }
  }

  return {
    host: blockEl,
    isPropertyHost: true,
  };
}

export interface BlockElementLike {
  readonly isConnected: boolean;
}

export interface LinkedContainerLike<TBlock> {
  readonly isConnected: boolean;
  querySelectorAll(selector: string): ArrayLike<TBlock>;
}

export interface MutationNodeLike<TBlock> {
  readonly nodeType: number;
  matches?(selector: string): boolean;
  querySelectorAll?(selector: string): ArrayLike<TBlock>;
}

export interface MutationRecordLike<TBlock> {
  readonly addedNodes: ArrayLike<MutationNodeLike<TBlock>>;
}

export interface MutationObserverLike<TTarget = unknown> {
  observe(target: TTarget, options?: MutationObserverInit): void;
  disconnect(): void;
}

export interface LinkedReferencesControllerOptions<
  TBlock extends BlockElementLike,
  TContainer extends LinkedContainerLike<TBlock>,
  TRoot = unknown
> {
  findContainer: () => TContainer | null;
  getWatchRoot: () => TRoot | null;
  processBlocks: (blocks: TBlock[]) => void | Promise<void>;
  createObserver: (
    callback: (mutations: MutationRecordLike<TBlock>[]) => void
  ) => MutationObserverLike<TContainer | TRoot>;
}

export interface LinkedReferencesController {
  start: () => void;
  sync: () => void;
  dispose: () => void;
}

export function collectBlockContentElements<TBlock extends BlockElementLike>(
  mutations: Iterable<MutationRecordLike<TBlock>>
): TBlock[] {
  const blocks = new Set<TBlock>();

  for (const mutation of mutations) {
    for (let i = 0; i < mutation.addedNodes.length; i += 1) {
      const node = mutation.addedNodes[i];
      if (!node || node.nodeType !== 1) continue;

      if (
        typeof node.matches === "function" &&
        node.matches(BLOCK_CONTENT_SELECTOR)
      ) {
        blocks.add(node as unknown as TBlock);
      }

      if (typeof node.querySelectorAll === "function") {
        const descendants = node.querySelectorAll(BLOCK_CONTENT_SELECTOR);
        for (let j = 0; j < descendants.length; j += 1) {
          blocks.add(descendants[j]);
        }
      }
    }
  }

  return Array.from(blocks);
}

export function createLinkedReferencesController<
  TBlock extends BlockElementLike,
  TContainer extends LinkedContainerLike<TBlock>,
  TRoot = unknown
>(
  options: LinkedReferencesControllerOptions<TBlock, TContainer, TRoot>
): LinkedReferencesController {
  let currentContainer: TContainer | null = null;
  let rootAttached = false;
  let disposed = false;

  const linkedObserver = options.createObserver((mutations) => {
    if (disposed) return;

    const blocks = collectBlockContentElements(mutations);
    if (blocks.length > 0) {
      void options.processBlocks(blocks);
    }
  });

  const rootObserver = options.createObserver(() => {
    if (disposed) return;

    if (!currentContainer || !currentContainer.isConnected) {
      sync();
    }
  });

  function ensureRootObserver() {
    if (disposed || rootAttached) return;

    const watchRoot = options.getWatchRoot();
    if (!watchRoot) return;

    rootObserver.observe(watchRoot, OBSERVER_CONFIG);
    rootAttached = true;
  }

  function sync() {
    if (disposed) return;

    ensureRootObserver();

    const nextContainer = options.findContainer();
    if (nextContainer !== currentContainer) {
      linkedObserver.disconnect();
      currentContainer = nextContainer;
      if (currentContainer) {
        linkedObserver.observe(currentContainer, OBSERVER_CONFIG);
      }
    }

    if (currentContainer) {
      const existingBlocks = Array.from(
        currentContainer.querySelectorAll(BLOCK_CONTENT_SELECTOR)
      );
      if (existingBlocks.length > 0) {
        void options.processBlocks(existingBlocks);
      }
    }
  }

  return {
    start: sync,
    sync,
    dispose() {
      disposed = true;
      linkedObserver.disconnect();
      rootObserver.disconnect();
      currentContainer = null;
      rootAttached = false;
    },
  };
}
