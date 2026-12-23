import { describe, expect, test } from "bun:test";
import type { LayoutFrame } from "@slock/types";
import type { Op } from "@slock/ui/editor/quill";
import {
  COLUMNS_EMBED,
  embedValue,
  isColumnsValue,
} from "../../../../packages/plugins/src/canvas/client/lib/canvasEmbedValues";
import type { LineEntry } from "../../../../packages/plugins/src/canvas/client/lib/canvasLineIds";
import { mergeCanvasOps } from "../../../../packages/plugins/src/canvas/client/lib/canvasMerge";

type Line = [id: string, html: string];

const COLUMNS: LayoutFrame = { id: "cols", index: 0, kind: "columns", weights: [1, 1] };
const SECOND: LayoutFrame = { ...COLUMNS, index: 1 };

function entry([id, html]: Line, frames: LayoutFrame[] = []): LineEntry {
  return {
    id,
    node: { checked: false, frames, html, id, indent: 0, kind: "paragraph", level: 0 },
  };
}

function linesOps(lines: Line[]): Op[] {
  return lines.flatMap(([id, html]) => [
    { insert: html },
    { attributes: { sid: id }, insert: "\n" },
  ]);
}

function side(lines: Line[]) {
  return { entries: lines.map((line) => entry(line)), ops: linesOps(lines) };
}

function merge(base: Line[], local: Line[], remote: Line[]) {
  let created = 0;
  const ops = mergeCanvasOps(
    { base: side(base), local: side(local), remote: side(remote) },
    () => `new${++created}`,
  );
  return ops
    .map((op) => (typeof op.insert === "string" ? op.insert : "?"))
    .join("")
    .split("\n")
    .slice(0, -1);
}

const A: Line = ["a", "one"];
const B: Line = ["b", "two"];
const C: Line = ["c", "three"];
const abc = [A, B, C];

describe("merging lines", () => {
  test("each side editing a different line keeps both", () => {
    expect(
      merge(
        abc,
        [
          ["a", "one!"],
          ["b", "two"],
          ["c", "three"],
        ],
        [
          ["a", "one"],
          ["b", "two"],
          ["c", "three?"],
        ],
      ),
    ).toEqual(["one!", "two", "three?"]);
  });

  test("both typing in one line keeps both", () => {
    expect(merge([["a", "mid"]], [["a", "mid!"]], [["a", "x mid"]])).toEqual(["x mid!"]);
  });

  test("the same edit on both sides is not doubled", () => {
    expect(merge([["a", "one"]], [["a", "one!"]], [["a", "one!"]])).toEqual(["one!"]);
  });

  test("a line I deleted stays gone when they left it alone", () => {
    expect(merge(abc, [A, C], abc)).toEqual(["one", "three"]);
  });

  test("a line I deleted comes back with their edit", () => {
    expect(merge(abc, [A, C], [A, ["b", "two?"], C])).toEqual(["one", "two?", "three"]);
  });

  test("a line they deleted stays gone when I left it alone", () => {
    expect(merge(abc, abc, [A, C])).toEqual(["one", "three"]);
  });

  test("a line they deleted stays when I edited it", () => {
    expect(merge(abc, [A, ["b", "two!"], C], [A, C])).toEqual(["one", "two!", "three"]);
  });

  test("a line they added shows up", () => {
    expect(merge(abc, abc, [...abc, ["d", "four"]])).toEqual(["one", "two", "three", "four"]);
  });

  test("a line I added between two stays between them", () => {
    expect(merge(abc, [A, ["n", "mine"], B, C], [A, B, ["c", "three?"]])).toEqual([
      "one",
      "mine",
      "two",
      "three?",
    ]);
  });

  test("both adding a line at the end keeps both", () => {
    expect(merge(abc, [...abc, ["m", "mine"]], [...abc, ["t", "theirs"]])).toEqual([
      "one",
      "two",
      "three",
      "mine",
      "theirs",
    ]);
  });

  test("a line they moved is moved in the result", () => {
    expect(merge(abc, abc, [C, A, B])).toEqual(["three", "one", "two"]);
  });
});

describe("merging columns", () => {
  const columns = (left: string, right: string): Op[] => [
    {
      attributes: { sid: "cols" },
      insert: {
        canvasColumns: {
          columns: [linesOps([["l", left]]), linesOps([["r", right]])],
          id: "cols",
          weights: [1, 1],
        },
      },
    },
  ];
  const columnSide = (left: string, right: string) => ({
    entries: [entry(["l", left], [COLUMNS]), entry(["r", right], [SECOND])],
    ops: columns(left, right),
  });

  function merged(base: [string, string], local: [string, string], remote: [string, string]) {
    const [block] = mergeCanvasOps(
      { base: columnSide(...base), local: columnSide(...local), remote: columnSide(...remote) },
      () => "new",
    );
    const value = embedValue(block?.insert, COLUMNS_EMBED);
    const texts = (ops: Op[]) => ops.map((op) => String(op.insert)).join("");
    return isColumnsValue(value) ? value.columns.map(texts) : [];
  }

  test("each side editing a different column keeps both", () => {
    expect(merged(["left", "right"], ["left!", "right"], ["left", "right?"])).toEqual([
      "left!\n",
      "right?\n",
    ]);
  });

  test("both typing in one column keeps both", () => {
    expect(merged(["mid", "right"], ["mid!", "right"], ["x mid", "right"])).toEqual([
      "x mid!\n",
      "right\n",
    ]);
  });

  test("their edit alone passes through", () => {
    expect(merged(["left", "right"], ["left", "right"], ["left", "right?"])).toEqual([
      "left\n",
      "right?\n",
    ]);
  });
});
