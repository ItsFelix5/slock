import { isRecord } from "@slock/core";
import { parseRules, type Rules } from "@slock/plugins/notification-groups/contract";

// What the page tells its own app server, so notifications keep working once the window is gone.
export type Snapshot = { enabled: boolean; rules: Rules; showText: boolean };

export type DesktopSettings = { autostart: boolean; staySignedIn: boolean };

export function parseSnapshot(value: unknown): Snapshot | undefined {
  if (!isRecord(value)) return;
  const rules = parseRules(value.rules);
  if (!rules) return;
  return { enabled: value.enabled === true, rules, showText: value.showText === true };
}
