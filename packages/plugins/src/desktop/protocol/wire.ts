import { isRecord } from "@slock/core";
import { parseRules, type Rules } from "@slock/plugins/notification-groups/contract";

// What the page tells its own app server, so notifications keep working once the window is gone.
export type Snapshot = { enabled: boolean; rules: Rules; showText: boolean };

// One switch: start at login and stay signed in, so notifications arrive with no window open.
export type DesktopSettings = { background: boolean };

// `build` changes when the app is updated, and tells an older page to reload.
export type DesktopState = DesktopSettings & { build: number };

// Sent to the window that is already open, in place of opening another.
export const showEvent = (url: string | undefined) => ({
  type: "desktop_show" as const,
  url,
});

// Sent to the open window when the app is quit.
export const quitEvent = () => ({ type: "desktop_quit" as const });

// A path inside the app, as the page's history writes them.
export const VIEW_RE = /^\/(?!\/|api\/)[\w./~:,;=&?%-]*$/;

// The window takes this title for a moment, so the app can find it and bring it forward.
export const RAISE_TITLE = "slock: opening";

export const LINK_RE = /^(?:slack|web\+slock):/;

export function parseSnapshot(value: unknown): Snapshot | undefined {
  if (!isRecord(value)) return;
  const rules = parseRules(value.rules);
  if (!rules) return;
  return { enabled: value.enabled === true, rules, showText: value.showText === true };
}
