import "@logseq/libs";
import type { EntityID, PageEntity } from "@logseq/libs/dist/LSPlugin";
import { logseq as PL } from "../package.json";
import {
  createLinkedReferencesController,
  resolveUnlinkButtonHost,
} from "./linkedReferences";
import { reviewReference } from "./referenceReview";
import type { ReferenceTarget } from "./referenceReview";
import { unlinkContent } from "./unlinkContent";
import { escapeRegExp } from "./utils";

const pluginId = PL.id;
const doc = parent.document;
const highlightClass = "logseq-linker-highlight";
const contentSelector = ".inline, .is-paragraph, h1, h2, h3, h4, h5, h6";
const HIDDEN_BY_LINKER = "logseq-linker-hidden";

/**
 * Get the stable current Reference Target and its current names.
 */
async function getReferenceTarget(): Promise<ReferenceTarget | undefined> {
  const page = await logseq.Editor.getCurrentPage();
  if (!page) return;

  const currentPage = page as PageEntity;
  const canonicalName = currentPage.originalName || currentPage.name;
  const aliases: string[] = [];
  const pageWithAliases = page as PageEntity & {
    alias?: Array<{ id: EntityID }>;
  };
  if (pageWithAliases.alias) {
    for (const alias of pageWithAliases.alias) {
      const aliasPage = await logseq.Editor.getPage(alias.id);
      if (aliasPage) {
        const pageAlias = aliasPage as PageEntity;
        aliases.push(pageAlias.originalName || pageAlias.name);
      }
    }
  }

  return {
    uuid: currentPage.uuid,
    canonicalName,
    aliases,
  };
}

function getPageNames(target: ReferenceTarget): string[] {
  return [target.canonicalName, ...target.aliases]
    .sort((a: string, b: string) => b.length - a.length)
    .map((name: string) => name.toLowerCase());
}

function buildRegex(pageNames: string[]): RegExp {
  const reStr = "(" + pageNames.map(escapeRegExp).join("|") + ")";
  return new RegExp(reStr, "ig");
}

function linkLegacyAliases(content: string, aliases: string[]): string {
  if (aliases.length === 0) return content;

  // Issue #3 will move aliases into the Markdown-aware engine. Keep the
  // prototype behavior available until that path is migrated.
  const aliasNames = [...aliases].sort((a, b) => b.length - a.length);
  return content.replace(
    buildRegex(aliasNames),
    (match: string, _: string, offset: number) => {
      let cursor = offset;
      while (cursor >= 0) {
        if (/\s/.test(content[cursor]) || content[cursor] === "]") {
          break;
        }
        if (content[cursor] === "[" || content[cursor] === "#") {
          return match;
        }
        cursor -= 1;
      }
      return `[[${match}]]`;
    }
  );
}

// ── Helpers to find unlinked references DOM elements ──

function getUnlinkedContainer(): Element | null {
  return (
    doc.querySelector(".unlinked-references") ||
    doc.querySelector(".page-unlinked.references")
  );
}

function getUnlinkedTitleEl(): Element | null {
  const container = getUnlinkedContainer();
  if (!container) return null;
  return (
    container.querySelector(".foldable-title") ||
    container.querySelector(".ls-foldable-title") ||
    container.querySelector(".content > .flex > .content")
  );
}

function getUnlinkedContentEl(): Element | null {
  const container = getUnlinkedContainer();
  if (!container) return null;
  return (
    container.querySelector(".ls-foldable-content") ||
    container.querySelector(".content > .flex + *")
  );
}

function isUnlinkedCollapsed(): boolean {
  const content = getUnlinkedContentEl();
  if (!content) return true;
  const style = window.getComputedStyle(content);
  return content.classList.contains("hidden") || style.display === "none";
}

// ── Link All button ──

function addUnlinkedHeaderButtons() {
  const titleEl = getUnlinkedTitleEl();
  if (!titleEl) return;

  const collapsed = isUnlinkedCollapsed();

  // Link All button
  let linkAllButton = doc.querySelector(".link-all-button") as HTMLButtonElement | null;
  if (!linkAllButton) {
    linkAllButton = doc.createElement("button");
    linkAllButton.className = "link-all-button";
    linkAllButton.innerHTML = "Link All";
    if (collapsed) linkAllButton.style.display = "none";

    linkAllButton.addEventListener("click", (e) => {
      e.stopImmediatePropagation();
      const allButtons = doc.querySelectorAll(".link-button");
      allButtons.forEach((btn) => (btn as HTMLButtonElement).click());
    });

    const wrapper = doc.createElement("span");
    wrapper.appendChild(linkAllButton);
    titleEl.appendChild(wrapper);
  } else {
    linkAllButton.style.display = collapsed ? "none" : "inline-block";
  }

  // Toggle visibility on header click
  if (!titleEl.hasAttribute("data-linker-listener")) {
    titleEl.setAttribute("data-linker-listener", "1");
    titleEl.addEventListener("click", () => {
      setTimeout(() => {
        const nowCollapsed = isUnlinkedCollapsed();
        if (linkAllButton) {
          linkAllButton.style.display = nowCollapsed ? "none" : doc.querySelector(".link-button") ? "inline-block" : "none";
        }
      }, 100);
    });
  }
}

// ── Per-block link button ──

function addButton(blockEl: Element, target: ReferenceTarget) {
  addUnlinkedHeaderButtons();

  const blockID = blockEl.getAttribute("blockid");
  if (!blockID) return;

  // Link button
  if (!blockEl.querySelector(".link-button")) {
    const linkButton = doc.createElement("button");
    linkButton.className = "link-button";
    linkButton.innerHTML = "link";

    linkButton.addEventListener("click", async (e) => {
      e.stopImmediatePropagation();

      const block = await logseq.Editor.getBlock(blockID);
      if (!block || !block.content) return;

      const result = reviewReference({
        target,
        block: {
          uuid: blockID,
          content: block.content,
          format: block.format || "markdown",
        },
        action: "link",
      });
      const reviewedContent = result.mutation?.content ?? block.content;
      const updatedContent = linkLegacyAliases(
        reviewedContent,
        target.aliases
      );
      if (updatedContent === block.content) return;

      await logseq.Editor.updateBlock(blockID, updatedContent);

      const highlights = blockEl.querySelectorAll(`.${highlightClass}`);
      highlights.forEach((h) => h.remove());
      linkButton.style.display = "none";
    });

    const buttonHost = blockEl.querySelector(contentSelector);
    if (buttonHost) buttonHost.appendChild(linkButton);
  }
}

// ── Highlight unlinked mentions ──

function hasUnlinkedMention(blockEl: Element, pageNames: string[]): boolean {
  const blockID = blockEl.getAttribute("blockid");
  if (!blockID) return false;

  const contentElements = blockEl.querySelectorAll(contentSelector);
  const re = buildRegex(pageNames);

  for (const content of contentElements) {
    let child = content.firstChild;
    while (child) {
      if (child.nodeType === 3) {
        re.lastIndex = 0;
        if (re.test(child.textContent || "")) return true;
      }
      if (
        child instanceof Element &&
        ["B", "I", "EM", "STRONG", "MARK", "DEL"].includes(child.tagName)
      ) {
        let inner = child.firstChild;
        while (inner) {
          if (inner.nodeType === 3) {
            re.lastIndex = 0;
            if (re.test(inner.textContent || "")) return true;
          }
          inner = inner.nextSibling;
        }
      }
      child = child.nextSibling;
    }
  }
  return false;
}

async function addHighlight(blockEl: Element) {
  const contentElements = blockEl.querySelectorAll(contentSelector);
  const resolvedTarget = await getReferenceTarget();
  if (!resolvedTarget) return;
  const target: ReferenceTarget = resolvedTarget;
  const pageNames = getPageNames(target);

  // No unlinked mention at all → hide
  if (!hasUnlinkedMention(blockEl, pageNames)) {
    const lsBlock = blockEl.closest(".ls-block");
    if (lsBlock) {
      (lsBlock as HTMLElement).style.display = "none";
      lsBlock.classList.add(HIDDEN_BY_LINKER);
    }
    hideEmptyPageGroup(blockEl);
    return;
  }

  const re = buildRegex(pageNames);

  contentElements.forEach((content) => {
    let child = content.firstChild;
    const pureText: ChildNode[] = [];
    const formatText: { parent: ChildNode; children: ChildNode[] }[] = [];

    while (child) {
      if (child.nodeType === 3) {
        pureText.push(child);
      }
      if (
        child instanceof Element &&
        ["B", "I", "EM", "STRONG", "MARK", "DEL"].includes(child.tagName)
      ) {
        formatText.push({ parent: child, children: [] });
      }
      child = child.nextSibling;
    }

    for (const fmt of formatText) {
      child = fmt.parent.firstChild;
      while (child) {
        if (child.nodeType === 3) {
          fmt.children.push(child);
        }
        child = child.nextSibling;
      }
    }

    function newHighlightNode(textNode: ChildNode): HTMLSpanElement {
      const text = textNode.textContent || "";
      if (re.test(text)) {
        re.lastIndex = 0;
        addButton(blockEl, target);
      }
      re.lastIndex = 0;
      const domText = text.replace(
        re,
        `<span class="${highlightClass}">$1</span>`
      );
      const span = document.createElement("span");
      span.innerHTML = domText;
      return span;
    }

    pureText.forEach((c) => {
      content.replaceChild(newHighlightNode(c), c);
    });

    formatText.forEach((boldNode) => {
      boldNode.children.forEach((c) => {
        boldNode.parent.replaceChild(newHighlightNode(c), c);
      });
    });
  });

  // After processing, check page group
  hideEmptyPageGroup(blockEl);
}

function hideEmptyPageGroup(blockEl: Element) {
  const pageGroup = blockEl.closest(".references-blocks-item");
  if (!pageGroup) return;

  const allBlocks = pageGroup.querySelectorAll(".ls-block[blockid]");
  const allInvisible = Array.from(allBlocks).every((b) => {
    return (b as HTMLElement).style.display === "none";
  });

  if (allInvisible) {
    (pageGroup as HTMLElement).style.display = "none";
    pageGroup.classList.add(HIDDEN_BY_LINKER);
  }
}

// ── Unlink button for linked references ──

function addUnlinkButton(blockEl: Element, pageNames: string[]) {
  if (blockEl.querySelector(".unlink-button")) return;

  const blockID = blockEl.getAttribute("blockid");
  if (!blockID) return;

  const unlinkButton = doc.createElement("button");
  unlinkButton.className = "unlink-button";
  unlinkButton.innerHTML = "unlink";

  unlinkButton.addEventListener("click", async (e) => {
    e.stopImmediatePropagation();

    const block = await logseq.Editor.getBlock(blockID);
    if (!block || !block.content) return;

    const content = block.content;
    const newContent = unlinkContent(content, pageNames);

    if (newContent === content) return;

    await logseq.Editor.editBlock(blockID);
    await logseq.Editor.updateBlock(blockID, newContent);

    setTimeout(() => {
      logseq.Editor.exitEditingMode();
    }, 100);

    unlinkButton.style.display = "none";
  });

  const { host, isPropertyHost } = resolveUnlinkButtonHost<Element, Element>(
    blockEl,
    contentSelector
  );
  if (isPropertyHost) {
    host.classList.add("logseq-linker-property-host");
    unlinkButton.classList.add("unlink-button--property");
  }
  host.appendChild(unlinkButton);
}

function processLinkedBlock(blockEl: Element, pageNames: string[]) {
  const pageRefs = blockEl.querySelectorAll(".page-ref");
  let hasMatch = false;
  for (const ref of pageRefs) {
    const dataRef = ref.getAttribute("data-ref") || "";
    if (pageNames.includes(dataRef.toLowerCase())) {
      hasMatch = true;
      break;
    }
  }
  if (!hasMatch) {
    const tags = blockEl.querySelectorAll("a.tag");
    for (const tag of tags) {
      const dataRef = tag.getAttribute("data-ref") || "";
      if (pageNames.includes(dataRef.toLowerCase())) {
        hasMatch = true;
        break;
      }
    }
  }

  if (hasMatch) addUnlinkButton(blockEl, pageNames);
}

async function processLinkedBlocks(blocks: Element[]) {
  if (blocks.length === 0) return;

  const target = await getReferenceTarget();
  if (!target) return;

  const pageNames = getPageNames(target);
  for (const blockEl of blocks) {
    if (blockEl.isConnected) {
      processLinkedBlock(blockEl, pageNames);
    }
  }
}

// ── Main ──

async function main() {
  console.info(`#${pluginId}: MAIN`);

  logseq.provideStyle(`
    button.link-button, button.link-all-button,
    button.unlink-button {
      float: right;
      padding-left: 5px;
      padding-right: 5px;
      border: 1px solid var(--ls-border-color);
      border-radius: 4px;
      opacity: 0.6;
      transition: .3s;
    }
    button.link-button:hover, button.link-all-button:hover,
    button.unlink-button:hover {
      opacity: 1;
    }
    .logseq-linker-property-host {
      position: relative;
    }
    button.unlink-button.unlink-button--property {
      float: none;
      position: absolute;
      top: 0;
      right: 0;
      z-index: 1;
    }
    button.link-all-button {
      margin-left: auto;
    }
    span.${highlightClass} {
      background-color: yellow;
    }
    .dark span.${highlightClass} {
      background-color: #ffff0030;
    }
  `);

  const obConfig = { childList: true, subtree: true };

  // ── Unlinked references observer ──
  let unlinkedRefsContainer: Element | null;

  const unlinkCallback: MutationCallback = (mutationsList) => {
    for (const mutation of mutationsList) {
      const addedNode = mutation.addedNodes[0] as Element | undefined;
      if (addedNode && addedNode.childNodes?.length) {
        const blocks = addedNode.querySelectorAll(".block-content");
        if (blocks.length) {
          unlinkObserver.disconnect();
          blocks.forEach((b) => addHighlight(b));
          if (unlinkedRefsContainer) {
            unlinkObserver.observe(unlinkedRefsContainer, obConfig);
          }
        }
      }
    }
  };

  const unlinkObserver = new MutationObserver(unlinkCallback);

  function addUnlinkedObserver() {
    unlinkedRefsContainer = doc.querySelector(".page-unlinked.references");
    if (!unlinkedRefsContainer) {
      setTimeout(addUnlinkedObserver, 200);
      return;
    }
    unlinkObserver.observe(unlinkedRefsContainer, obConfig);
  }

  // ── Linked references observer ──
  const linkedController = createLinkedReferencesController<
    Element,
    Element,
    Element
  >({
    findContainer: () =>
      doc.querySelector("#main-content-container .page-linked.references") ||
      doc.querySelector(".page-linked.references"),
    getWatchRoot: () =>
      doc.querySelector("#main-content-container") || doc.body,
    processBlocks: processLinkedBlocks,
    createObserver: (callback) => new MutationObserver(callback),
  });

  addUnlinkedObserver();
  linkedController.start();

  let routeSyncTimer: ReturnType<typeof setTimeout> | undefined;

  logseq.App.onRouteChanged(() => {
    if (routeSyncTimer !== undefined) {
      clearTimeout(routeSyncTimer);
    }
    linkedController.sync();
    routeSyncTimer = setTimeout(() => {
      addUnlinkedObserver();
      linkedController.sync();
    }, 50);
  });

  logseq.beforeunload(async () => {
    if (routeSyncTimer !== undefined) {
      clearTimeout(routeSyncTimer);
    }
    unlinkObserver.disconnect();
    linkedController.dispose();
  });
}

logseq.ready(main).catch(console.error);
