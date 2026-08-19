import "@logseq/libs";
import type { EntityID, PageEntity } from "@logseq/libs/dist/LSPlugin";
import { logseq as PL } from "../package.json";
import { reviewReference } from "./referenceReview";
import type { ReferenceTarget } from "./referenceReview";
import { escapeRegExp } from "./utils";

const pluginId = PL.id;
const doc = parent.document;
const highlightClass = "logseq-linker-highlight";
const contentSelector = ".inline, .is-paragraph, h1, h2, h3, h4, h5, h6";
const HIDDEN_BY_LINKER = "logseq-linker-hidden";
const IGNORED_BY_LINKER = "logseq-linker-ignored";

// ── Ignore store (persisted via logseq.settings) ──

// Structure: { "pageName": ["blockUuid1", "blockUuid2", ...] }
// Cached in memory for fast lookups.
let ignoredCache: Record<string, string[]> = {};

function loadIgnored() {
  ignoredCache = (logseq.settings?.ignoredBlocks as Record<string, string[]>) || {};
}

function saveIgnored() {
  logseq.updateSettings({ ignoredBlocks: { ...ignoredCache } });
}

function isIgnored(pageName: string, blockUuid: string): boolean {
  const key = pageName.toLowerCase();
  return ignoredCache[key]?.includes(blockUuid) ?? false;
}

function addIgnored(pageName: string, blockUuid: string) {
  const key = pageName.toLowerCase();
  if (!ignoredCache[key]) ignoredCache[key] = [];
  if (!ignoredCache[key].includes(blockUuid)) {
    ignoredCache[key].push(blockUuid);
    saveIgnored();
  }
}

function removeIgnored(pageName: string, blockUuid: string) {
  const key = pageName.toLowerCase();
  if (!ignoredCache[key]) return;
  ignoredCache[key] = ignoredCache[key].filter((id) => id !== blockUuid);
  if (ignoredCache[key].length === 0) delete ignoredCache[key];
  saveIgnored();
}

// ── Show Ignored toggle state (in-memory, per session) ──
let showIgnored = false;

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

// ── Show Ignored toggle + Link All button ──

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

  // Show Ignored toggle — inserted between title and content
  let toggleLabel = doc.querySelector(".logseq-linker-show-ignored") as HTMLLabelElement | null;
  if (!toggleLabel) {
    const container = getUnlinkedContainer();
    if (!container) return;

    // Debug: log DOM structure to find correct insertion point
    console.info(`[${pluginId}] unlinked container classes:`, container.className);
    console.info(`[${pluginId}] unlinked container children:`,
      Array.from(container.children).map((c) => c.tagName + "." + c.className.replace(/\s+/g, ".")).join(" | "));
    const firstChild = container.children[0];
    if (firstChild) {
      console.info(`[${pluginId}] first child's children:`,
        Array.from(firstChild.children).map((c) => c.tagName + "." + c.className.replace(/\s+/g, ".")).join(" | "));
    }

    toggleLabel = doc.createElement("label");
    toggleLabel.className = "logseq-linker-show-ignored";
    if (collapsed) toggleLabel.style.display = "none";

    const checkbox = doc.createElement("input");
    checkbox.type = "checkbox";
    checkbox.checked = showIgnored;
    checkbox.addEventListener("change", (e) => {
      e.stopImmediatePropagation();
      showIgnored = (e.target as HTMLInputElement).checked;
      applyIgnoredVisibility();
    });

    const text = doc.createTextNode(" Show Ignored");
    toggleLabel.appendChild(checkbox);
    toggleLabel.appendChild(text);

    // Insert as second child of the container (after title, before content)
    if (container.children.length > 1) {
      container.insertBefore(toggleLabel, container.children[1]);
    } else {
      container.appendChild(toggleLabel);
    }
  } else {
    toggleLabel.style.display = collapsed ? "none" : "";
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
        if (toggleLabel) {
          toggleLabel.style.display = nowCollapsed ? "none" : "";
        }
      }, 100);
    });
  }
}

/**
 * Apply visibility to all ignored blocks based on showIgnored state.
 */
function applyIgnoredVisibility() {
  const ignoredEls = doc.querySelectorAll(`.${IGNORED_BY_LINKER}`);
  ignoredEls.forEach((el) => {
    (el as HTMLElement).style.display = showIgnored ? "" : "none";
  });

  // Re-check page groups
  const unlinkedContainer = doc.querySelector(".page-unlinked.references");
  if (!unlinkedContainer) return;
  const pageGroups = unlinkedContainer.querySelectorAll(".references-blocks-item");
  pageGroups.forEach((group) => {
    const allBlocks = group.querySelectorAll(".ls-block[blockid]");
    const allInvisible = Array.from(allBlocks).every((b) => {
      const style = (b as HTMLElement).style.display;
      return style === "none";
    });
    if (allInvisible) {
      (group as HTMLElement).style.display = "none";
    } else {
      (group as HTMLElement).style.display = "";
      group.classList.remove(HIDDEN_BY_LINKER);
    }
  });
}

// ── Per-block link + ignore buttons ──

function addButton(
  blockEl: Element,
  target: ReferenceTarget,
  legacyIgnoredPageKey: string
) {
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
        ignored: isIgnored(legacyIgnoredPageKey, blockID),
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

      // Also hide ignore button
      const ignoreBtn = blockEl.querySelector(".ignore-button");
      if (ignoreBtn) (ignoreBtn as HTMLElement).style.display = "none";
    });

    const buttonHost = blockEl.querySelector(contentSelector);
    if (buttonHost) buttonHost.appendChild(linkButton);
  }

  // Ignore button
  if (!blockEl.querySelector(".ignore-button")) {
    const ignoreButton = doc.createElement("button");
    ignoreButton.className = "ignore-button";
    ignoreButton.innerHTML = "ignore";

    ignoreButton.addEventListener("click", (e) => {
      e.stopImmediatePropagation();
      addIgnored(legacyIgnoredPageKey, blockID);

      const lsBlock = blockEl.closest(".ls-block");
      if (lsBlock) {
        lsBlock.classList.add(IGNORED_BY_LINKER);
        if (!showIgnored) {
          (lsBlock as HTMLElement).style.display = "none";
        }
      }
      hideEmptyPageGroup(blockEl);

      // Switch button to "unignore"
      ignoreButton.innerHTML = "unignore";
      ignoreButton.className = "ignore-button unignored";
      replaceIgnoreListener(
        ignoreButton,
        blockEl,
        legacyIgnoredPageKey,
        blockID
      );
    });

    const buttonHost = blockEl.querySelector(contentSelector);
    if (buttonHost) buttonHost.appendChild(ignoreButton);
  }
}

function replaceIgnoreListener(
  btn: HTMLButtonElement,
  blockEl: Element,
  legacyIgnoredPageKey: string,
  blockID: string
) {
  const newBtn = btn.cloneNode(true) as HTMLButtonElement;
  btn.replaceWith(newBtn);

  newBtn.addEventListener("click", (e) => {
    e.stopImmediatePropagation();
    removeIgnored(legacyIgnoredPageKey, blockID);

    const lsBlock = blockEl.closest(".ls-block");
    if (lsBlock) {
      lsBlock.classList.remove(IGNORED_BY_LINKER);
      (lsBlock as HTMLElement).style.display = "";
    }

    // Restore page group visibility
    const pageGroup = blockEl.closest(".references-blocks-item");
    if (pageGroup) {
      (pageGroup as HTMLElement).style.display = "";
      pageGroup.classList.remove(HIDDEN_BY_LINKER);
    }

    newBtn.innerHTML = "ignore";
    newBtn.className = "ignore-button";
    // Re-attach original ignore listener via another clone
    const freshBtn = newBtn.cloneNode(true) as HTMLButtonElement;
    newBtn.replaceWith(freshBtn);
    freshBtn.addEventListener("click", (e2) => {
      e2.stopImmediatePropagation();
      addIgnored(legacyIgnoredPageKey, blockID);

      const lsBlock2 = blockEl.closest(".ls-block");
      if (lsBlock2) {
        lsBlock2.classList.add(IGNORED_BY_LINKER);
        if (!showIgnored) {
          (lsBlock2 as HTMLElement).style.display = "none";
        }
      }
      hideEmptyPageGroup(blockEl);
      freshBtn.innerHTML = "unignore";
      freshBtn.className = "ignore-button unignored";
      replaceIgnoreListener(freshBtn, blockEl, legacyIgnoredPageKey, blockID);
    });
  });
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

  const legacyIgnoredPageKey = target.canonicalName.toLowerCase();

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

  // Check if ignored
  const blockID = blockEl.getAttribute("blockid") || blockEl.closest(".ls-block")?.getAttribute("blockid");
  if (blockID && isIgnored(legacyIgnoredPageKey, blockID)) {
    const lsBlock = blockEl.closest(".ls-block");
    if (lsBlock) {
      lsBlock.classList.add(IGNORED_BY_LINKER);
      if (!showIgnored) {
        (lsBlock as HTMLElement).style.display = "none";
      }
    }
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
        addButton(blockEl, target, legacyIgnoredPageKey);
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

  // After adding buttons, if ignored, set button to "unignore"
  if (blockID && isIgnored(legacyIgnoredPageKey, blockID)) {
    const ignoreBtn = blockEl.querySelector(".ignore-button") as HTMLButtonElement | null;
    if (ignoreBtn) {
      ignoreBtn.innerHTML = "unignore";
      ignoreBtn.className = "ignore-button unignored";
      replaceIgnoreListener(
        ignoreBtn,
        blockEl,
        legacyIgnoredPageKey,
        blockID
      );
    }
  }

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
    let newContent = content;
    for (const name of pageNames) {
      const escaped = escapeRegExp(name);
      newContent = newContent.replace(
        new RegExp(`\\[\\[(${escaped})\\]\\]`, "gi"),
        "$1"
      );
      newContent = newContent.replace(
        new RegExp(`#(${escaped})(?=\\s|$|[.,;:!?)])`, "gi"),
        "$1"
      );
    }

    if (newContent === content) return;

    await logseq.Editor.editBlock(blockID);
    await logseq.Editor.updateBlock(blockID, newContent);

    setTimeout(() => {
      logseq.Editor.exitEditingMode();
    }, 100);

    unlinkButton.style.display = "none";
  });

  const target = blockEl.querySelector(contentSelector);
  if (target) target.appendChild(unlinkButton);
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

async function processLinkedRefs(blockEl: Element) {
  const target = await getReferenceTarget();
  if (!target) return;
  processLinkedBlock(blockEl, getPageNames(target));
}

// ── Main ──

async function main() {
  console.info(`#${pluginId}: MAIN`);

  loadIgnored();

  logseq.provideStyle(`
    button.link-button, button.link-all-button,
    button.unlink-button, button.ignore-button {
      float: right;
      padding-left: 5px;
      padding-right: 5px;
      border: 1px solid var(--ls-border-color);
      border-radius: 4px;
      opacity: 0.6;
      transition: .3s;
    }
    button.link-button:hover, button.link-all-button:hover,
    button.unlink-button:hover, button.ignore-button:hover {
      opacity: 1;
    }
    button.link-all-button {
      margin-left: auto;
    }
    button.ignore-button {
      margin-left: 4px;
    }
    button.ignore-button.unignored {
      color: var(--ls-link-text-color, #045591);
    }
    .${IGNORED_BY_LINKER} {
      opacity: 0.5;
    }
    .logseq-linker-show-ignored {
      margin-left: 8px;
      font-size: 12px;
      opacity: 0.7;
      cursor: pointer;
      user-select: none;
    }
    .logseq-linker-show-ignored input {
      vertical-align: middle;
      cursor: pointer;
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
  let linkedRefsContainer: Element | null;

  const linkedCallback: MutationCallback = (mutationsList) => {
    for (const mutation of mutationsList) {
      const addedNode = mutation.addedNodes[0] as Element | undefined;
      if (addedNode && addedNode.childNodes?.length) {
        const blocks = addedNode.querySelectorAll(".block-content");
        if (blocks.length) {
          linkedObserver.disconnect();
          blocks.forEach((b) => processLinkedRefs(b));
          if (linkedRefsContainer) {
            linkedObserver.observe(linkedRefsContainer, obConfig);
          }
        }
      }
    }
  };

  const linkedObserver = new MutationObserver(linkedCallback);

  function addLinkedObserver() {
    linkedRefsContainer = doc.querySelector(".page-linked.references");
    if (!linkedRefsContainer) {
      setTimeout(addLinkedObserver, 200);
      return;
    }
    linkedObserver.observe(linkedRefsContainer, obConfig);
  }

  addUnlinkedObserver();
  addLinkedObserver();

  logseq.App.onRouteChanged(() => {
    showIgnored = false;
    setTimeout(() => {
      addUnlinkedObserver();
      addLinkedObserver();
    }, 50);
  });

  logseq.beforeunload(async () => {
    unlinkObserver.disconnect();
    linkedObserver.disconnect();
  });
}

logseq.ready(main).catch(console.error);
