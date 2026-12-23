import { describe, expect, test } from "bun:test";
import type { Op } from "@slock/ui/editor/quill";
import {
  mergedOrder,
  rebase,
} from "../../../../packages/plugins/src/canvas/client/lib/canvasThreeWay";

const text = (ops: Op[]) =>
  ops.map((op) => (typeof op.insert === "string" ? op.insert : "")).join("");
const line = (value: string, attributes?: Op["attributes"]): Op[] => [
  { insert: value, ...(attributes ? { attributes } : {}) },
  { insert: "\n" },
];

describe("rebase", () => {
  test("an edit at the end and an edit at the start both survive", () => {
    const merged = rebase({
      base: line("mid"),
      local: line("mid!"),
      remote: line("x mid"),
    });
    expect(text(merged)).toBe("x mid!\n");
  });

  test("their deletion of a word I did not touch is kept", () => {
    const merged = rebase({
      base: line("one two three"),
      local: line("one two three!"),
      remote: line("one three"),
    });
    expect(text(merged)).toBe("one three!\n");
  });

  test("both typing at the same spot keeps every character", () => {
    const merged = rebase({ base: line("one"), local: line("one!"), remote: line("one?") });
    expect(text(merged)).toHaveLength("one!?\n".length);
    expect(text(merged)).toContain("!");
    expect(text(merged)).toContain("?");
    expect(text(merged).startsWith("one")).toBe(true);
  });

  test("my bold survives their append", () => {
    const merged = rebase({
      base: line("one"),
      local: [{ attributes: { bold: true }, insert: "one" }, { insert: "\n" }],
      remote: line("one two"),
    });
    expect(merged[0]).toEqual({ attributes: { bold: true }, insert: "one" });
    expect(text(merged)).toBe("one two\n");
  });
});

describe("mergedOrder", () => {
  const all = (...ids: string[]) => new Set(ids);

  test("a block they appended lands after mine", () => {
    const ids = { base: ["a", "b", "c"], local: ["a", "b", "c"], remote: ["a", "b", "c", "d"] };
    expect(mergedOrder(ids, all("a", "b", "c", "d"))).toEqual(["a", "b", "c", "d"]);
  });

  test("a block I moved stays where I put it", () => {
    const ids = { base: ["a", "b", "c"], local: ["c", "a", "b"], remote: ["a", "b", "c"] };
    expect(mergedOrder(ids, all("a", "b", "c"))).toEqual(["c", "a", "b"]);
  });

  test("a block I added follows the block above it after they reorder", () => {
    const ids = { base: ["a", "b", "c"], local: ["a", "x", "b", "c"], remote: ["a", "c", "b"] };
    expect(mergedOrder(ids, all("a", "b", "c", "x"))).toEqual(["a", "x", "c", "b"]);
  });

  test("a block added above everything goes first", () => {
    const ids = { base: ["a"], local: ["x", "a"], remote: ["a"] };
    expect(mergedOrder(ids, all("a", "x"))).toEqual(["x", "a"]);
  });

  test("a block dropped from the kept set is gone", () => {
    const ids = { base: ["a", "b", "c"], local: ["a", "b", "c"], remote: ["a", "c"] };
    expect(mergedOrder(ids, all("a", "c"))).toEqual(["a", "c"]);
  });

  test("their move of a block I did not touch wins", () => {
    const ids = { base: ["a", "b", "c"], local: ["a", "b", "c"], remote: ["c", "a", "b"] };
    expect(mergedOrder(ids, all("a", "b", "c"))).toEqual(["c", "a", "b"]);
  });
});
