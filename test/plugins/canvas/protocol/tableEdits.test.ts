import { describe, expect, test } from "bun:test";
import type { CanvasNode, CanvasTable } from "@slock/types";
import { editOf, Server, sectionId } from "./canvasSimulator.ts";

const cell = (n: number, html: string) => ({ contentId: sectionId(n), html });

function makeTable(frames: CanvasTable["frames"] = []): CanvasTable {
  return {
    columns: [
      { id: "col:aaaa", width: 100 },
      { id: "col:bbbb", width: 200 },
    ],
    frames,
    id: sectionId(1),
    kind: "table",
    rows: [
      { cells: [cell(10, "a1"), cell(11, "b1")], id: "row:rrr01" },
      { cells: [cell(12, "a2"), cell(13, "b2")], id: "row:rrr02" },
    ],
  };
}

const intro: CanvasNode = {
  checked: false,
  frames: [],
  html: "intro",
  id: sectionId(0),
  indent: 0,
  kind: "paragraph",
  level: 0,
};

function seeded(table: CanvasTable = makeTable()) {
  const server = new Server();
  server.apply(
    editOf({
      upserts: [
        { after: null, node: intro },
        { after: intro.id, node: table },
      ],
    }),
  );
  return server;
}

function tableOf(server: Server): CanvasTable {
  const table = server.nodes().find((node) => node.kind === "table");
  if (!table) throw new Error("no table");
  return table;
}

function replace(server: Server, table: CanvasTable) {
  server.apply(editOf({ upserts: [{ after: intro.id, node: table }] }));
}

describe("table edits", () => {
  test("editing one cell changes only that cell", () => {
    const server = seeded();
    const table = makeTable();
    const [first, second] = table.rows;
    if (!(first && second)) throw new Error("rows");
    replace(server, {
      ...table,
      rows: [{ ...first, cells: [cell(10, "a1 edited"), cell(11, "b1")] }, second],
    });
    expect(tableOf(server)).toEqual({
      ...table,
      rows: [{ ...first, cells: [cell(10, "a1 edited"), cell(11, "b1")] }, second],
    });
  });

  test("a row added in the middle keeps both neighbours", () => {
    const server = seeded();
    const table = makeTable();
    const [first, second] = table.rows;
    if (!(first && second)) throw new Error("rows");
    const added = { cells: [cell(20, "n1"), cell(21, "n2")], id: "row:rrr03" };
    replace(server, { ...table, rows: [first, added, second] });
    expect(tableOf(server).rows.map((row) => row.id)).toEqual([
      "row:rrr01",
      "row:rrr03",
      "row:rrr02",
    ]);
    expect(tableOf(server).rows[1]).toEqual(added);
  });

  test("a removed row is gone", () => {
    const server = seeded();
    const table = makeTable();
    const [first] = table.rows;
    if (!first) throw new Error("rows");
    replace(server, { ...table, rows: [first] });
    expect(tableOf(server).rows).toEqual([first]);
  });

  test("a removed column takes its cell out of every row", () => {
    const server = seeded();
    const table = makeTable();
    const [column] = table.columns;
    if (!column) throw new Error("columns");
    replace(server, {
      ...table,
      columns: [column],
      rows: table.rows.map((row) => ({ ...row, cells: row.cells.slice(0, 1) })),
    });
    const after = tableOf(server);
    expect(after.columns).toEqual([column]);
    expect(after.rows.map((row) => row.cells.map((entry) => entry.html))).toEqual([["a1"], ["a2"]]);
  });

  test("a column added at the end gets a cell in every row", () => {
    const server = seeded();
    const table = makeTable();
    replace(server, {
      ...table,
      columns: [...table.columns, { id: "col:cccc", width: 150 }],
      rows: table.rows.map((row, index) => ({
        ...row,
        cells: [...row.cells, cell(30 + index, `c${index + 1}`)],
      })),
    });
    const after = tableOf(server);
    expect(after.columns.map((column) => column.id)).toEqual(["col:aaaa", "col:bbbb", "col:cccc"]);
    expect(after.rows.map((row) => row.cells.map((entry) => entry.html))).toEqual([
      ["a1", "b1", "c1"],
      ["a2", "b2", "c2"],
    ]);
  });

  test("resizing a column keeps the cells", () => {
    const server = seeded();
    const table = makeTable();
    replace(server, {
      ...table,
      columns: [{ id: "col:aaaa", width: 320 }, ...table.columns.slice(1)],
    });
    expect(tableOf(server)).toEqual({
      ...table,
      columns: [
        { id: "col:aaaa", width: 320 },
        { id: "col:bbbb", width: 200 },
      ],
    });
  });

  test("reordering rows reorders them on the server", () => {
    const server = seeded();
    const table = makeTable();
    replace(server, { ...table, rows: [...table.rows].reverse() });
    expect(tableOf(server).rows.map((row) => row.id)).toEqual(["row:rrr02", "row:rrr01"]);
  });

  test("a table beside a paragraph in a column keeps its frame and cells", () => {
    const column = (index: number): CanvasTable["frames"] => [
      { id: sectionId(100), index, kind: "columns", weights: [3, 3] },
    ];
    const table = makeTable(column(1));
    const beside = { ...intro, frames: column(0) };
    const server = new Server();
    server.apply(
      editOf({
        upserts: [
          { after: null, node: beside },
          { after: beside.id, node: table },
        ],
      }),
    );
    expect(server.nodes()).toEqual([beside, table]);
  });

  test("deleting the table leaves the rest", () => {
    const server = seeded();
    server.apply(editOf({ deleted: [sectionId(1)] }));
    expect(server.nodes()).toEqual([intro]);
  });
});
