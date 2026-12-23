import type { CanvasEdit, CanvasNode } from "@slock/types";

type Touched = Pick<CanvasEdit, "deleted" | "upserts">;

// Each node as this editor last saw it on Slack, which the server checks a save against.
export function createSeenNodes(nodes: CanvasNode[]) {
  let seen = new Map<string, CanvasNode[]>();

  function accept(next: CanvasNode[]) {
    seen = new Map(next.map((node) => [node.id, [node]]));
  }
  accept(nodes);

  return {
    accept,
    attempted({ upserts }: Touched) {
      for (const { node } of upserts) seen.get(node.id)?.push(node);
    },
    baseFor: ({ deleted, upserts }: Touched) =>
      [...deleted, ...upserts.map(({ node }) => node.id)].flatMap((id) => seen.get(id) ?? []),
    saved({ deleted, upserts }: Touched) {
      for (const { node } of upserts) seen.set(node.id, [node]);
      for (const id of deleted) seen.delete(id);
    },
  };
}
