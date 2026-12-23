import { describe, expect, test } from "bun:test";
import { addBounded, setBounded } from "@slock/core";

describe("bounded collections", () => {
  test("a set drops its oldest value past the limit", () => {
    const set = new Set<number>();
    for (const value of [1, 2, 3, 4]) addBounded(set, value, 3);
    expect([...set]).toEqual([2, 3, 4]);
  });

  test("a map drops its oldest key past the limit", () => {
    const map = new Map<string, number>();
    for (const [key, value] of [
      ["a", 1],
      ["b", 2],
      ["c", 3],
      ["d", 4],
    ] as const)
      setBounded(map, key, value, 3);
    expect([...map]).toEqual([
      ["b", 2],
      ["c", 3],
      ["d", 4],
    ]);
  });

  test("rewriting a key makes it the newest", () => {
    const map = new Map<string, number>();
    for (const [key, value] of [
      ["a", 1],
      ["b", 2],
      ["a", 3],
      ["c", 4],
    ] as const)
      setBounded(map, key, value, 3);
    expect([...map]).toEqual([
      ["b", 2],
      ["a", 3],
      ["c", 4],
    ]);
    setBounded(map, "d", 5, 3);
    expect([...map.keys()]).toEqual(["a", "c", "d"]);
  });
});
