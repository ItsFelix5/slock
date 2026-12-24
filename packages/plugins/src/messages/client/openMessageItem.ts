import { showKeyHints } from "@slock/ui";

const OPENABLE = [
  "a[href]",
  ".bk-mention[tabindex]",
  ".bk-canvas",
  "button.message-file-card",
  ".zoomable-image-trigger",
  "video",
  ".audio-file-play",
].join();
const NOT_CONTENT = ".message-meta, .media-frame-toggle, .video-player-corner";

function isShown(element: Element) {
  if (element.closest(NOT_CONTENT) || !element.getClientRects().length) return false;
  const clamp = element.closest(".clamp");
  return !clamp || element.getBoundingClientRect().top < clamp.getBoundingClientRect().bottom;
}

export function openMessageItem(row: Element) {
  const byTarget = new Map<string | Element, HTMLElement>();
  for (const element of row.querySelectorAll<HTMLElement>(`.message-body :is(${OPENABLE})`)) {
    const key = element.getAttribute("href") ?? element;
    if (!byTarget.has(key) && isShown(element)) byTarget.set(key, element);
  }
  const items = [...byTarget.values()];
  if (items.length > 1) showKeyHints(items);
  else items[0]?.click();
}
