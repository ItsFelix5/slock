import { describe, expect, test } from "bun:test";
import type { CanvasTable } from "@slock/types";
import type { TableEmbedValue } from "../../../../packages/plugins/src/canvas/client/lib/canvasEmbedValues";
import { mergeTable } from "../../../../packages/plugins/src/canvas/client/lib/canvasTableMerge";

type Row = [string, string[]];
type Rows = Row[];

function table(columnIds: string[], rows: Rows, widths: Record<string, number> = {}) {
  const columns = columnIds.map((id) => ({ id, width: widths[id] ?? 100 }));
  const contentId = (row: string, index: number) => `${row}-${columnIds[index]}`;
  const value: TableEmbedValue = {
    columns,
    id: "T",
    rows: rows.map(([id, texts]) => ({
      cells: texts.map((text, index) => ({
        contentId: contentId(id, index),
        ops: [{ insert: text }, { insert: "\n" }],
      })),
      id,
    })),
  };
  const node: CanvasTable = {
    columns,
    frames: [],
    id: "T",
    kind: "table",
    rows: rows.map(([id, texts]) => ({
      cells: texts.map((html, index) => ({ contentId: contentId(id, index), html })),
      id,
    })),
  };
  return { node, value };
}

function merge(
  base: ReturnType<typeof table>,
  local: ReturnType<typeof table>,
  remote: ReturnType<typeof table>,
) {
  let created = 0;
  const merged = mergeTable(
    { base: base.value, local: local.value, remote: remote.value },
    { base: [base.node], local: [local.node], remote: [remote.node] },
    () => `new${++created}`,
  );
  const texts = merged.rows.map((row) =>
    row.cells.map((cell) =>
      cell.ops
        .map((op) => String(op.insert))
        .join("")
        .replace(/\n$/, ""),
    ),
  );
  return { created, merged, texts };
}

const cols = ["A", "B"];
const R1: Row = ["r1", ["a", "b"]];
const R2: Row = ["r2", ["c", "d"]];
const grid: Rows = [R1, R2];

describe("table merge", () => {
  test("each side editing a different cell keeps both edits", () => {
    const { texts } = merge(
      table(cols, grid),
      table(cols, [["r1", ["a!", "b"]], R2]),
      table(cols, [R1, ["r2", ["c", "d?"]]]),
    );
    expect(texts).toEqual([
      ["a!", "b"],
      ["c", "d?"],
    ]);
  });

  test("both typing in one cell keeps both edits", () => {
    const { texts } = merge(
      table(cols, [["r1", ["mid", "b"]]]),
      table(cols, [["r1", ["mid!", "b"]]]),
      table(cols, [["r1", ["x mid", "b"]]]),
    );
    expect(texts).toEqual([["x mid!", "b"]]);
  });

  test("a row they added shows up beside my cell edit", () => {
    const { texts, merged } = merge(
      table(cols, grid),
      table(cols, [["r1", ["a!", "b"]], R2]),
      table(cols, [...grid, ["r3", ["e", "f"]]]),
    );
    expect(merged.rows.map((row) => row.id)).toEqual(["r1", "r2", "r3"]);
    expect(texts[0]).toEqual(["a!", "b"]);
    expect(texts[2]).toEqual(["e", "f"]);
  });

  test("a row I added survives their edit elsewhere", () => {
    const { merged } = merge(
      table(cols, grid),
      table(cols, [...grid, ["mine", ["x", "y"]]]),
      table(cols, [["r1", ["a?", "b"]], R2]),
    );
    expect(merged.rows.map((row) => row.id)).toEqual(["r1", "r2", "mine"]);
  });

  test("a row I deleted stays gone when they left it alone", () => {
    const { merged } = merge(table(cols, grid), table(cols, [R1]), table(cols, grid));
    expect(merged.rows.map((row) => row.id)).toEqual(["r1"]);
  });

  test("a row I deleted comes back when they wrote in it", () => {
    const { texts, merged } = merge(
      table(cols, grid),
      table(cols, [R1]),
      table(cols, [R1, ["r2", ["c", "d?"]]]),
    );
    expect(merged.rows.map((row) => row.id)).toEqual(["r1", "r2"]);
    expect(texts[1]).toEqual(["c", "d?"]);
  });

  test("a row both of us deleted stays gone", () => {
    const { merged } = merge(table(cols, grid), table(cols, [R1]), table(cols, [R1]));
    expect(merged.rows.map((row) => row.id)).toEqual(["r1"]);
  });

  test("a column they added is kept with their cells", () => {
    const { texts, merged } = merge(
      table(cols, grid),
      table(cols, [["r1", ["a!", "b"]], R2]),
      table(
        ["A", "B", "C"],
        [
          ["r1", ["a", "b", "x"]],
          ["r2", ["c", "d", "y"]],
        ],
      ),
    );
    expect(merged.columns.map((column) => column.id)).toEqual(["A", "B", "C"]);
    expect(texts).toEqual([
      ["a!", "b", "x"],
      ["c", "d", "y"],
    ]);
  });

  test("a row I added gets blank cells in their new column", () => {
    const { texts, created } = merge(
      table(cols, grid),
      table(cols, [...grid, ["mine", ["m1", "m2"]]]),
      table(
        ["A", "B", "C"],
        [
          ["r1", ["a", "b", "x"]],
          ["r2", ["c", "d", "y"]],
        ],
      ),
    );
    expect(texts[2]).toEqual(["m1", "m2", ""]);
    expect(created).toBe(1);
  });

  test("my column width survives their edit", () => {
    const { merged } = merge(
      table(cols, grid),
      table(cols, grid, { A: 240 }),
      table(cols, [["r1", ["a?", "b"]], R2]),
    );
    expect(merged.columns).toEqual([
      { id: "A", width: 240 },
      { id: "B", width: 100 },
    ]);
  });

  test("their width change on a column I left alone wins", () => {
    const { merged } = merge(
      table(cols, grid),
      table(cols, [["r1", ["a!", "b"]], R2]),
      table(cols, grid, { B: 300 }),
    );
    expect(merged.columns.find((column) => column.id === "B")?.width).toBe(300);
  });
});
