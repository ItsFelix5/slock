import type { CanvasNode, CanvasTable } from "@slock/types";
import type { Op } from "@slock/ui/editor/quill";
import type { TableEmbedValue } from "./canvasEmbedValues";
import { mapSides, mergedOrder, rebase, type Sides } from "./canvasThreeWay";

type Side = keyof Sides<unknown>;

const SIDES: Side[] = ["base", "local", "remote"];
const BLANK_CELL: Op[] = [{ insert: "\n" }];

function asTable(nodes: CanvasNode[] | undefined): CanvasTable | undefined {
  const [node] = nodes ?? [];
  return node?.kind === "table" ? node : undefined;
}

// Rows and columns one side removed stay when the other side wrote in them.
function survivors(
  ids: Sides<string[]>,
  wrote: (side: "local" | "remote", id: string) => boolean,
): Set<string> {
  const present = mapSides(ids, (list) => new Set(list));
  const all = new Set([...ids.base, ...ids.local, ...ids.remote]);
  return new Set(
    [...all].filter((id) => {
      if (!present.base.has(id)) return true;
      const removedHere = !present.local.has(id);
      const removedThere = !present.remote.has(id);
      if (removedHere && removedThere) return false;
      return removedHere ? wrote("remote", id) : removedThere ? wrote("local", id) : true;
    }),
  );
}

export function mergeTable(
  values: Sides<TableEmbedValue>,
  nodes: Sides<CanvasNode[] | undefined>,
  newId: () => string,
): TableEmbedValue {
  const tables = mapSides(nodes, asTable);
  const htmlOf = mapSides(
    tables,
    (table) =>
      new Map(
        table?.rows.flatMap((row) => row.cells.map((cell) => [cell.contentId, cell.html])) ?? [],
      ),
  );
  const cellsOf = mapSides(values, (table) => {
    const cells = new Map<string, { contentId: string; ops: Op[] }>();
    for (const row of table.rows)
      row.cells.forEach((cell, index) => {
        cells.set(`${row.id} ${table.columns[index]?.id}`, cell);
      });
    return cells;
  });
  const changed = (side: "local" | "remote", contentId: string) =>
    htmlOf[side].get(contentId) !== htmlOf.base.get(contentId);
  const wroteIn = (side: "local" | "remote", match: (key: string) => boolean) =>
    [...cellsOf[side]].some(([key, cell]) => match(key) && changed(side, cell.contentId));
  const columnIds = mapSides(values, (table) => table.columns.map(({ id }) => id));
  const rowIds = mapSides(values, (table) => table.rows.map(({ id }) => id));
  const columns = mergedOrder(
    columnIds,
    survivors(columnIds, (side, id) => wroteIn(side, (key) => key.endsWith(` ${id}`))),
  );
  const rows = mergedOrder(
    rowIds,
    survivors(rowIds, (side, id) => wroteIn(side, (key) => key.startsWith(`${id} `))),
  );
  const columnOf = mapSides(
    values,
    (table) => new Map(table.columns.map((column) => [column.id, column])),
  );

  function cell(key: string) {
    const [before, mine, theirs] = SIDES.map((side) => cellsOf[side].get(key));
    if (before && mine && theirs && mine.contentId === theirs.contentId)
      return {
        contentId: mine.contentId,
        ops: rebase({ base: before.ops, local: mine.ops, remote: theirs.ops }),
      };
    return mine ?? theirs ?? { contentId: newId(), ops: BLANK_CELL };
  }

  return {
    columns: columns.flatMap((id) => {
      const mine = columnOf.local.get(id);
      const theirs = columnOf.remote.get(id);
      const column =
        mine && (!theirs || mine.width !== columnOf.base.get(id)?.width) ? mine : theirs;
      return column ? [column] : [];
    }),
    id: values.local.id,
    rows: rows.map((id) => ({ cells: columns.map((column) => cell(`${id} ${column}`)), id })),
  };
}
