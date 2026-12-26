type LinkHandler = (anchor: HTMLAnchorElement, event: MouseEvent) => boolean;

const handlers = new Set<LinkHandler>();

export function handleLink(
  anchor: HTMLAnchorElement,
  event: MouseEvent = new MouseEvent("click"),
): boolean {
  return [...handlers].some((handle) => handle(anchor, event));
}

// Opens an address the way clicking it in a message would.
export function openLink(href: string): boolean {
  const anchor = document.createElement("a");
  anchor.href = href;
  return handleLink(anchor);
}

export function opensBeside(event: MouseEvent): boolean {
  return event.shiftKey || event.ctrlKey || event.metaKey || event.button === 1;
}

// Solid 2 delegates click on body, where link tokens stop propagation. Capture sees it first.
// Editable links are skipped so editors keep their own link editing. Disabled editors have none.
// Middle click only fires auxclick, so both events route here.
function onClick(event: MouseEvent) {
  const isMiddle = event.type === "auxclick";
  if (isMiddle ? event.button !== 1 : event.button !== 0) return;
  if (event.altKey) return;
  const anchor =
    event.target instanceof Element ? event.target.closest<HTMLAnchorElement>("a[href]") : null;
  if (!anchor || (anchor.isContentEditable && !anchor.closest(".ql-disabled"))) return;
  if (!handleLink(anchor, event)) return;
  event.preventDefault();
  event.stopPropagation();
}

export function onLinkClick(handle: LinkHandler): () => void {
  if (!handlers.size) {
    document.addEventListener("click", onClick, true);
    document.addEventListener("auxclick", onClick, true);
  }
  handlers.add(handle);
  return () => {
    handlers.delete(handle);
    if (handlers.size) return;
    document.removeEventListener("click", onClick, true);
    document.removeEventListener("auxclick", onClick, true);
  };
}
