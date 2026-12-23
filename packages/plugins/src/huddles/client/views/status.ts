import type { Call } from "../call";

const LABELS = {
  connected: "",
  joining: "Joining…",
  reconnecting: "Reconnecting…",
} as const;

export function statusLabel(call: Call) {
  const active = call.active();
  if (!active) return "";
  return LABELS[active.status] || (call.weak() ? "Weak connection" : "");
}
