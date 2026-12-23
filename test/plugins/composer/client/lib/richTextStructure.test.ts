import { describe, expect, test } from "bun:test";
import { narrowByType } from "@slock/core";
import type { Block, ContainerBlock, LayoutBlock, RichTextBlock } from "@slock/types";
import type { DeltaOp } from "../../../../../packages/plugins/src/composer/client/lib/deltaLines";
import { buildRichTextBlocks } from "../../../../../packages/plugins/src/composer/client/lib/richTextBuild";
import { richTextDeltaOps } from "../../../../../packages/plugins/src/composer/client/lib/richTextLoad";

const line = (text: string, attributes?: Record<string, unknown>): DeltaOp[] => [
  { insert: text },
  { attributes, insert: "\n" },
];
const columnBreak: DeltaOp = { insert: { columnBreak: true } };

const layoutOf = (block: Block | undefined) => narrowByType<Block, LayoutBlock>(block, "layout");
const containerOf = (block: Block | undefined) =>
  narrowByType<Block, ContainerBlock>(block, "container");

function roundTrip(blocks: Block[]): Block[] {
  return buildRichTextBlocks(richTextDeltaOps(blocks));
}

describe("checklists", () => {
  const ops: DeltaOp[] = [
    ...line("todo", { list: "unchecked" }),
    ...line("done", { list: "checked" }),
  ];

  test("build a checklist list with a checked flag per item", () => {
    const [block] = buildRichTextBlocks(ops);
    expect(block).toEqual({
      elements: [
        {
          checklist: true,
          elements: [
            {
              checked: false,
              elements: [{ style: undefined, text: "todo", type: "text" }],
              type: "rich_text_section",
            },
            {
              checked: true,
              elements: [{ style: undefined, text: "done", type: "text" }],
              type: "rich_text_section",
            },
          ],
          style: "bullet",
          type: "rich_text_list",
        },
      ],
      type: "rich_text",
    });
  });

  test("do not merge with a plain bullet list", () => {
    const blocks = buildRichTextBlocks([...ops, ...line("plain", { list: "bullet" })]);
    expect(narrowByType<Block, RichTextBlock>(blocks[0], "rich_text")?.elements.length).toBe(2);
  });

  test("survive a load and rebuild", () => {
    const blocks = buildRichTextBlocks(ops);
    expect(roundTrip(blocks)).toEqual(blocks);
  });
});

describe("containers", () => {
  const ops: DeltaOp[] = [...line("Notes", { container: true }), ...line("body")];

  test("wrap everything after the title line", () => {
    const container = containerOf(buildRichTextBlocks([...line("before"), ...ops])[1]);
    expect(container?.title?.text).toBe("Notes");
    expect(container?.is_collapsible).toBe(true);
    expect(container?.child_blocks?.length).toBe(1);
  });

  test("an empty title is ignored", () => {
    const blocks = buildRichTextBlocks([...line("", { container: true }), ...line("body")]);
    expect(blocks.map((block) => block.type)).toEqual(["rich_text"]);
  });

  test("survive a load and rebuild", () => {
    const blocks = buildRichTextBlocks([...line("before"), ...ops]);
    expect(roundTrip(blocks)).toEqual(blocks);
  });
});

describe("column breaks", () => {
  const ops: DeltaOp[] = [...line("a"), columnBreak, ...line("b"), columnBreak, ...line("c")];

  test("split the message into one layout row of columns", () => {
    const layout = layoutOf(buildRichTextBlocks(ops)[0]);
    expect(layout?.rows.map((row) => row.items.length)).toEqual([3]);
    expect(layout?.label).not.toBe("");
    expect(layout?.is_label_visible).toBe(false);
  });

  test("start a new row after 3 columns", () => {
    const layout = layoutOf(buildRichTextBlocks([...ops, columnBreak, ...line("d")])[0]);
    expect(layout?.rows.map((row) => row.items.length)).toEqual([3, 1]);
  });

  test("work inside a container", () => {
    const container = containerOf(
      buildRichTextBlocks([...line("Title", { container: true }), ...ops])[0],
    );
    expect(container?.child_blocks?.[0]?.type).toBe("layout");
  });

  test("survive a load and rebuild", () => {
    const blocks = buildRichTextBlocks(ops);
    expect(roundTrip(blocks)).toEqual(blocks);
    const nested = buildRichTextBlocks([...line("Title", { container: true }), ...ops]);
    expect(roundTrip(nested)).toEqual(nested);
  });
});
