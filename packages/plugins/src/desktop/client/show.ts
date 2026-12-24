import type { GatewayEvent } from "@slock/types";
import { RAISE_TITLE } from "../protocol/wire";

// The app asks this window to come forward, in place of opening another.
export function showHandler(deps: {
  focus: () => void;
  hasFocus: () => boolean;
  later: (run: () => void, ms: number) => void;
  offerSwitch: () => void;
  open: (url: string) => void;
}) {
  return (event: GatewayEvent) => {
    if (event.type !== "desktop_show") return;
    if (event.url) deps.open(event.url);
    const { title } = document;
    document.title = RAISE_TITLE;
    deps.focus();
    // The app raises the window from outside, which takes a moment to show.
    deps.later(() => {
      if (document.title === RAISE_TITLE) document.title = title;
      if (!deps.hasFocus()) deps.offerSwitch();
    }, 1200);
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
