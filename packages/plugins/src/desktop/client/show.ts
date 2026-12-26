import type { GatewayEvent } from "@slock/types";
import { RAISE_TITLE } from "../protocol/wire";

// Longer than the app takes to look for the window.
const HOLD_MS = 1200;

// Keeps the title while opening a link rewrites it, then puts back whatever was wanted last.
export function holdTitle(marker: string): () => void {
  let wanted = document.title;
  const keep = () => {
    if (document.title === marker) return;
    wanted = document.title;
    document.title = marker;
  };
  const observer = new MutationObserver(keep);
  observer.observe(document.head, { characterData: true, childList: true, subtree: true });
  document.title = marker;
  let held = true;
  return () => {
    if (!held) return;
    held = false;
    observer.disconnect();
    document.title = wanted;
  };
}

// The app asks this window to come forward, in place of opening another.
export function showHandler(deps: {
  focus: () => void;
  hasFocus: () => boolean;
  later: (run: () => void, ms: number) => void;
  offerSwitch: () => void;
  open: (url: string) => void;
}) {
  let release = () => {};
  return (event: GatewayEvent) => {
    if (event.type !== "desktop_show") return;
    release();
    release = holdTitle(RAISE_TITLE);
    const held = release;
    if (event.url) deps.open(event.url);
    deps.focus();
    // The app raises the window from outside, which takes a moment to show.
    deps.later(() => {
      held();
      if (!deps.hasFocus()) deps.offerSwitch();
    }, HOLD_MS);
  };
}

// The app is quitting. A page may only close itself before it has navigated anywhere, so the
// app closes it from outside, and this says why if neither works.
export function quitHandler(deps: {
  close: () => void;
  gone: () => void;
  later: (run: () => void, ms: number) => void;
}) {
  return (event: GatewayEvent) => {
    if (event.type !== "desktop_quit") return;
    const release = holdTitle(RAISE_TITLE);
    deps.gone();
    deps.close();
    deps.later(release, HOLD_MS);
  };
}

// Browsers ignore a page raising itself unasked, but allow it from a click on its notification.
export function offerSwitch(): void {
  if (globalThis.Notification?.permission !== "granted") return;
  const note = new Notification("Slock is already open", {
    body: "Click to switch to it",
    tag: "slock-open",
  });
  note.onclick = () => {
    window.focus();
    note.close();
  };
}
