import { BLOCKS_CLIPBOARD_TYPE, fragmentToBlocks } from "@slock/blockkit";
import { domToMarkdown } from "@slock/ui";

const NOT_COPIED_SELECTOR = ".pronouns, .message-hover-actions, svg";

export function writeMessageClipboard(data: DataTransfer, container: HTMLElement): boolean {
  for (const item of container.querySelectorAll(NOT_COPIED_SELECTOR)) item.remove();
  const blocks = fragmentToBlocks(container);
  if (!blocks.length) return false;
  data.setData("text/html", container.innerHTML);
  // Meta items are spaced by CSS alone, so plain text would glue the name to the time.
  for (const item of container.querySelectorAll(".message-meta > :not(:last-child)"))
    item.append(" ");
  data.setData("text/plain", domToMarkdown(container));
  data.setData(BLOCKS_CLIPBOARD_TYPE, JSON.stringify(blocks));
  return true;
}

// `navigator.clipboard` refuses custom types, so only a real copy event can carry the blocks.
export function copyMessageElement(element: Element): boolean {
  const container = document.createElement("div");
  container.append(...element.cloneNode(true).childNodes);
  let written = false;
  const write = (event: ClipboardEvent) => {
    if (!event.clipboardData) return;
    written = writeMessageClipboard(event.clipboardData, container);
    if (written) event.preventDefault();
  };
  document.addEventListener("copy", write, { capture: true });
  document.execCommand("copy");
  document.removeEventListener("copy", write, { capture: true });
  return written;
}
