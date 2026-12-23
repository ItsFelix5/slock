import { describe, expect, test } from "bun:test";
import type { CanvasNode } from "@slock/types";
import { createSeenNodes } from "../../../../packages/plugins/src/canvas/client/lib/canvasSeen";

const line = (id: string, html: string): CanvasNode => ({
  checked: false,
  frames: [],
  html,
  id,
  indent: 0,
  kind: "paragraph",
  level: 0,
});

const upsert = (node: CanvasNode) => ({ after: null, node });

describe("seen nodes", () => {
  test("a save is checked against the version this editor last saw", () => {
    const seen = createSeenNodes([line("a", "one"), line("b", "two")]);
    expect(seen.baseFor({ deleted: [], upserts: [upsert(line("a", "one!"))] })).toEqual([
      line("a", "one"),
    ]);
  });

  test("deletions and upserts both contribute their base, deletions first", () => {
    const seen = createSeenNodes([line("a", "one"), line("b", "two")]);
    const touched = { deleted: ["b"], upserts: [upsert(line("a", "one!"))] };
    expect(seen.baseFor(touched)).toEqual([line("b", "two"), line("a", "one")]);
  });

  test("a new line has no base", () => {
    const seen = createSeenNodes([line("a", "one")]);
    expect(seen.baseFor({ deleted: [], upserts: [upsert(line("n", "new"))] })).toEqual([]);
  });

  test("a save in flight keeps both versions acceptable", () => {
    const seen = createSeenNodes([line("a", "one")]);
    const attempt = { deleted: [], upserts: [upsert(line("a", "one!"))] };
    seen.attempted(attempt);
    expect(seen.baseFor(attempt)).toEqual([line("a", "one"), line("a", "one!")]);
  });

  test("a finished save replaces what was seen and forgets deleted lines", () => {
    const seen = createSeenNodes([line("a", "one"), line("b", "two")]);
    const done = { deleted: ["b"], upserts: [upsert(line("a", "one!"))] };
    seen.attempted(done);
    seen.saved(done);
    expect(seen.baseFor({ deleted: [], upserts: [upsert(line("a", "x"))] })).toEqual([
      line("a", "one!"),
    ]);
    expect(seen.baseFor({ deleted: ["b"], upserts: [] })).toEqual([]);
  });

  test("accepting the server copy starts over", () => {
    const seen = createSeenNodes([line("a", "one")]);
    seen.accept([line("a", "theirs"), line("c", "added")]);
    expect(seen.baseFor({ deleted: [], upserts: [upsert(line("a", "mine"))] })).toEqual([
      line("a", "theirs"),
    ]);
    expect(seen.baseFor({ deleted: ["c"], upserts: [] })).toEqual([line("c", "added")]);
  });
});
