import { writeMessageClipboard } from "./api/messageClipboard";

const MESSAGE_CONTENT_SELECTOR = ".message-list, .thread-panel-messages";

function elementOf(node: Node): Element | null {
  return node instanceof Element ? node : node.parentElement;
}

// Cloning drops a list around items selected inside it, and keeps the number of its first item.
function cloneSelection(range: Range): HTMLElement {
  const container = document.createElement("div");
  const ancestor = range.commonAncestorContainer;
  if (ancestor instanceof HTMLUListElement || ancestor instanceof HTMLOListElement) {
    const list = ancestor.cloneNode(false);
    list.appendChild(range.cloneContents());
    container.append(list);
  } else {
    container.append(range.cloneContents());
  }
  const item = elementOf(range.startContainer)?.closest("li");
  const source = item?.parentElement;
  const first = container.querySelector("ul, ol");
  if (item && source instanceof HTMLOListElement && first instanceof HTMLOListElement)
    first.start = source.start + Array.from(source.children).indexOf(item);
  return container;
}

export function handleMessageCopy(e: ClipboardEvent) {
  if (e.defaultPrevented || !e.clipboardData) return;
  const sel = window.getSelection();
  if (!sel || sel.rangeCount === 0 || sel.isCollapsed) return;
  const range = sel.getRangeAt(0);
  if (!elementOf(range.commonAncestorContainer)?.closest(MESSAGE_CONTENT_SELECTOR)) return;
  if (writeMessageClipboard(e.clipboardData, cloneSelection(range))) e.preventDefault();
}
