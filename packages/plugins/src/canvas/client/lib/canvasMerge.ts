import type { CanvasNode } from "@slock/types";
import type { Op } from "@slock/ui/editor/quill";
import { sameNode } from "../../protocol/api";
import {
  COLUMNS_EMBED,
  type ColumnsEmbedValue,
  embedValue,
  isBlockEmbed,
  isColumnsValue,
  isTableValue,
  TABLE_EMBED,
} from "./canvasEmbedValues";
import type { LineEntry } from "./canvasLineIds";
import { mergeTable } from "./canvasTableMerge";
import { mapSides, mergedOrder, rebase, type Sides } from "./canvasThreeWay";

interface MergeSide {
  entries: LineEntry[];
  ops: Op[];
}

type Groups = Map<string, CanvasNode[]>;

interface MergeContext {
  groups: Sides<Groups>;
  newId: () => string;
}

function groupNodes(entries: LineEntry[]): Groups {
  const groups: Groups = new Map();
  for (const { id, node } of entries) {
    const columns = node.frames.flatMap((frame) => (frame.kind === "columns" ? [frame.id] : []));
    for (const owner of [id, ...columns]) {
      const group = groups.get(owner);
      if (group) group.push(node);
      else groups.set(owner, [node]);
    }
  }
  return groups;
}

function sameNodes(a: CanvasNode[] = [], b: CanvasNode[] = []): boolean {
  return (
    a.length === b.length &&
    a.every((node, index) => {
      const other = b[index];
      return !!other && sameNode(node, other);
    })
  );
}

function blocksById(ops: Op[]): Map<string, Op[]> {
  const blocks = new Map<string, Op[]>();
  let line: Op[] = [];
  function finish(attributes: Op["attributes"]) {
    const id = typeof attributes?.sid === "string" ? attributes.sid : "";
    blocks.set(id, [...(blocks.get(id) ?? []), ...line]);
    line = [];
  }
  for (const op of ops) {
    if (typeof op.insert !== "string") {
      line.push(op);
      if (op.insert && isBlockEmbed(op.insert)) finish(op.attributes);
      continue;
    }
    op.insert.split("\n").forEach((text, index, parts) => {
      if (text) line.push({ ...op, insert: text });
      if (index === parts.length - 1) return;
      line.push({ ...op, insert: "\n" });
      finish(op.attributes);
    });
  }
  return blocks;
}

function withoutIds(ops: Op[]): Op[] {
  return ops.map((op) => {
    if (!op.attributes?.sid) return op;
    const kept = Object.entries(op.attributes).filter(([key]) => key !== "sid");
    return { ...op, attributes: Object.fromEntries(kept) };
  });
}

function mergeColumns(values: Sides<ColumnsEmbedValue>, context: MergeContext) {
  const { base, local, remote } = values;
  const source = local.columns.length === base.columns.length ? remote : local;
  const resized =
    local.weights.join() !== base.weights.join() && local.columns.length === source.columns.length;
  return {
    columns: source.columns.map((ops, index) => {
      const [before, mine, theirs] = [base, local, remote].map((value) => value.columns[index]);
      return before && mine && theirs
        ? mergeOps({ base: before, local: mine, remote: theirs }, context)
        : ops;
    }),
    id: source.id,
    weights: resized ? local.weights : source.weights,
  };
}

function mergeBlock(id: string, sides: Sides<Op[]>, context: MergeContext): Op[] {
  const [first] = sides.local;
  const embed = first && typeof first.insert !== "string" ? first.insert : undefined;
  if (!(embed && isBlockEmbed(embed))) return rebase(sides);
  const columns = mapSides(sides, (ops) => embedValue(ops[0]?.insert, COLUMNS_EMBED));
  const { base, local, remote } = columns;
  if (isColumnsValue(base) && isColumnsValue(local) && isColumnsValue(remote))
    return [
      { ...first, insert: { [COLUMNS_EMBED]: mergeColumns({ base, local, remote }, context) } },
    ];
  const tables = mapSides(sides, (ops) => embedValue(ops[0]?.insert, TABLE_EMBED));
  if (isTableValue(tables.base) && isTableValue(tables.local) && isTableValue(tables.remote)) {
    const values = { base: tables.base, local: tables.local, remote: tables.remote };
    const nodes = mapSides(context.groups, (groups) => groups.get(id));
    return [{ ...first, insert: { [TABLE_EMBED]: mergeTable(values, nodes, context.newId) } }];
  }
  return sides.local;
}

function mergeOps(ops: Sides<Op[]>, context: MergeContext): Op[] {
  const { groups } = context;
  const { base, local, remote } = mapSides(ops, blocksById);
  const untouched = (side: "local" | "remote", id: string) =>
    sameNodes(groups.base.get(id), groups[side].get(id));
  const kept = new Map<string, Op[]>();
  for (const [id, mine] of local) {
    const theirs = remote.get(id);
    const before = base.get(id);
    if (!theirs) {
      if (!before) kept.set(id, mine);
      else if (!untouched("local", id)) kept.set(id, withoutIds(mine));
    } else if (untouched("remote", id) || sameNodes(groups.local.get(id), groups.remote.get(id)))
      kept.set(id, mine);
    else if (before && !untouched("local", id))
      kept.set(id, mergeBlock(id, { base: before, local: mine, remote: theirs }, context));
    else kept.set(id, theirs);
  }
  for (const [id, theirs] of remote)
    if (!(local.has(id) || (base.has(id) && untouched("remote", id)))) kept.set(id, theirs);
  const ids = mapSides({ base, local, remote }, (blocks) => [...blocks.keys()]);
  return mergedOrder(ids, kept).flatMap((id) => kept.get(id) ?? []);
}

export function blockChanged(before: LineEntry[], after: LineEntry[], id: string): boolean {
  return !sameNodes(groupNodes(before).get(id), groupNodes(after).get(id));
}

export function mergeCanvasOps(sides: Sides<MergeSide>, newId: () => string): Op[] {
  return mergeOps(
    mapSides(sides, (side) => side.ops),
    { groups: mapSides(sides, (side) => groupNodes(side.entries)), newId },
  );
}
