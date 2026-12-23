import { describe, expect, test } from "bun:test";
import type { CanvasControl, CanvasEdit, CanvasNode } from "@slock/types";
import { onlyAnnotates } from "../../../../packages/plugins/src/canvas/protocol/commentEdit";

const line = (id: string, html: string): CanvasNode => ({
  checked: false,
  frames: [],
  html,
  id,
  indent: 0,
  kind: "paragraph",
  level: 0,
});

const table = (html: string): CanvasNode => ({
  columns: [{ id: "c1", width: 100 }],
  frames: [],
  id: "t",
  kind: "table",
  rows: [{ cells: [{ contentId: "x", html }], id: "r1" }],
});

const nodes = [line("a", "hello world"), line("b", "second"), table("cell")];

function edit(parts: Partial<CanvasEdit>): CanvasEdit {
  return { base: [], controls: [], deleted: [], title: null, upserts: [], ...parts };
}

const upsert = (node: CanvasNode, after: string | null) => ({ after, node });
const annotated = '<annotation id="temp:C:x1">world</annotation>';

describe("a commenter's edit", () => {
  test("wrapping text in an annotation is allowed", () => {
    expect(
      onlyAnnotates(nodes, edit({ upserts: [upsert(line("a", `hello ${annotated}`), null)] })),
    ).toBe(true);
  });

  test("an annotation inside a table cell is allowed", () => {
    expect(
      onlyAnnotates(
        nodes,
        edit({ upserts: [upsert(table('<annotation id="temp:C:x1">cell</annotation>'), "b")] }),
      ),
    ).toBe(true);
  });

  test("an annotation that splits a bold run is still the same text", () => {
    const bolded = [line("a", "<b>hello world</b>")];
    const split = '<b>hello </b><annotation id="temp:C:x1"><b>world</b></annotation>';
    expect(onlyAnnotates(bolded, edit({ upserts: [upsert(line("a", split), null)] }))).toBe(true);
  });

  test("changing the text is refused", () => {
    expect(onlyAnnotates(nodes, edit({ upserts: [upsert(line("a", "hello there"), null)] }))).toBe(
      false,
    );
  });

  test("adding formatting is refused", () => {
    expect(
      onlyAnnotates(nodes, edit({ upserts: [upsert(line("a", "hello <b>world</b>"), null)] })),
    ).toBe(false);
  });

  test("a link target change is refused", () => {
    const linked = [line("a", '<a href="https://a.test">hello</a>')];
    const moved = line("a", '<a href="https://b.test">hello</a>');
    expect(onlyAnnotates(linked, edit({ upserts: [upsert(moved, null)] }))).toBe(false);
  });

  test("changing a table cell is refused", () => {
    expect(onlyAnnotates(nodes, edit({ upserts: [upsert(table("other"), "b")] }))).toBe(false);
  });

  test("moving a line is refused", () => {
    expect(onlyAnnotates(nodes, edit({ upserts: [upsert(line("a", "hello world"), "b")] }))).toBe(
      false,
    );
  });

  test("a line that does not exist is refused", () => {
    expect(onlyAnnotates(nodes, edit({ upserts: [upsert(line("z", "new"), "b")] }))).toBe(false);
  });

  test("deleting is refused", () => {
    expect(onlyAnnotates(nodes, edit({ deleted: ["a"] }))).toBe(false);
  });

  test("renaming is refused", () => {
    expect(onlyAnnotates(nodes, edit({ title: "New title" }))).toBe(false);
  });

  test("a control other than an annotation is refused", () => {
    const emoji: CanvasControl = { id: "c1", kind: "emoji", name: "tada" };
    expect(onlyAnnotates(nodes, edit({ controls: [emoji] }))).toBe(false);
  });

  test("an annotation control is allowed", () => {
    const note: CanvasControl = { id: "temp:C:x1", kind: "annotation" };
    expect(
      onlyAnnotates(
        nodes,
        edit({ controls: [note], upserts: [upsert(line("a", `hello ${annotated}`), null)] }),
      ),
    ).toBe(true);
  });
});
