import { createSignal, untrack } from "solid-js";
import { handleLink } from "../../linkClick";
import type { EditorTarget } from "../editorTarget";

interface LinkEditState {
  anchorEl: HTMLElement;
  button: boolean;
  index: number;
  length: number;
  text: string;
  url: string;
}

// Links in nested editors also sit inside the outer one, which must leave them alone.
function ownLink(target: EditorTarget, node: EventTarget | Node | null) {
  const element = node instanceof Element ? node : node instanceof Node ? node.parentElement : null;
  const link = element?.closest("a");
  return link?.closest(target.rootSelector) === target.root && link.getAttribute("href")
    ? link
    : undefined;
}

function openTab(link: HTMLAnchorElement, event?: MouseEvent) {
  if (handleLink(link, event)) return;
  window.open(link.href, "_blank", "noopener,noreferrer");
}

export function caretLink(target: EditorTarget) {
  return ownLink(target, window.getSelection()?.focusNode ?? null);
}

export function toggleLinkButton(target: EditorTarget, node: HTMLElement) {
  const link = target.linkAt(node);
  if (link) target.formatText(link, { link_button: !link.button }, "user");
}

export function followLink(target: EditorTarget, link: HTMLAnchorElement) {
  if (target.isEnabled()) openTab(link);
  else link.click();
}

export function createLinkEditController(getTarget: () => EditorTarget | undefined) {
  const [state, setState] = createSignal<LinkEditState | undefined>(undefined);

  const close = () => setState(undefined);

  const openFromNode = (target: EditorTarget, node: HTMLElement) => {
    const link = target.linkAt(node);
    if (link) setState({ anchorEl: node, ...link, text: node.textContent ?? "" });
  };

  const clicked = (event: MouseEvent) => {
    const target = getTarget();
    const link = target && ownLink(target, event.target);
    return link ? { link, target } : undefined;
  };

  const handleClick = (event: MouseEvent) => {
    const found = clicked(event);
    if (!found) return;
    if (found.target.isEnabled()) {
      event.preventDefault();
      openFromNode(found.target, found.link);
    } else if (found.link.isContentEditable && window.getSelection()?.isCollapsed) {
      // Browsers do not follow links inside editable content.
      openTab(found.link, event);
    }
  };

  const handleDoubleClick = (event: MouseEvent) => {
    const found = clicked(event);
    if (!found?.target.isEnabled()) return;
    event.preventDefault();
    openTab(found.link, event);
  };

  const revalidate = () => {
    const target = getTarget();
    const current = untrack(state);
    if (!(target && current)) return;
    const link = target.linkAt(current.anchorEl);
    if (!link) {
      close();
      return;
    }
    if (
      link.index !== current.index ||
      link.length !== current.length ||
      link.button !== current.button
    ) {
      setState({ ...current, ...link });
    }
  };

  const toggleButton = () => {
    const target = getTarget();
    const current = state();
    if (target && current) toggleLinkButton(target, current.anchorEl);
  };

  const update = (url: string, text: string) => {
    const target = getTarget();
    const current = state();
    if (!(target && current)) return;
    const cleanUrl = url.trim();
    const cleanText = text || cleanUrl;
    if (!cleanText || (cleanUrl === current.url && cleanText === current.text)) return;
    const link = target.linkAt(current.anchorEl);
    if (!link) return;
    if (cleanText === current.text) {
      target.formatText(link, { link: cleanUrl }, "api");
      return;
    }
    target.replaceText(
      link,
      cleanText,
      { ...target.getFormat(link), link: cleanUrl || undefined },
      "api",
    );
  };

  return { close, handleClick, handleDoubleClick, revalidate, state, toggleButton, update };
}
