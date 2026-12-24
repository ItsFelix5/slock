import type { Transaction } from "prosemirror-state";

export type Source = "user" | "api" | "silent";

export const SOURCE_META = "source";

export function sourceOf(tr: Transaction): Source {
  return tr.getMeta(SOURCE_META) ?? "user";
}
