import type { CanvasEdit, CanvasNode } from "@slock/types";
import { sameNode } from "./diff.ts";

// Writing a node someone else changed since the editor saw it would silently drop their change.
export function staleEdit(nodes: CanvasNode[], edit: CanvasEdit): boolean {
  const current = new Map(nodes.map((node) => [node.id, node]));
  const mine = new Map(edit.upserts.map(({ node }) => [node.id, node]));
  const seen = new Map<string, CanvasNode[]>();
  for (const node of edit.base) seen.set(node.id, [...(seen.get(node.id) ?? []), node]);
  return [...seen].some(([id, versions]) => {
    const now = current.get(id);
    const wanted = mine.get(id);
    if (!now) return !!wanted;
    return ![...versions, ...(wanted ? [wanted] : [])].some((version) => sameNode(now, version));
  });
}
