import { expect, test } from "bun:test";
import {
  type DeltaOp,
  mrkdwnText,
} from "../../../../../packages/plugins/src/composer/client/lib/deltaLines";
import { buildRichTextBlocks } from "../../../../../packages/plugins/src/composer/client/lib/richTextBuild";
import { richTextDeltaOps } from "../../../../../packages/plugins/src/composer/client/lib/richTextLoad";

const ops = [
  { insert: "a" },
  { attributes: { blockquote: true, list: "bullet" }, insert: "\n" },
  { insert: "b" },
  { attributes: { list: "bullet" }, insert: "\n" },
];

test("quoted list items become a bordered list apart from unquoted ones", () => {
  expect(buildRichTextBlocks(ops)).toMatchObject([
    { elements: [{ border: 1, style: "bullet" }, { style: "bullet" }], type: "rich_text" },
  ]);
  expect(JSON.stringify(buildRichTextBlocks(ops)).match(/border/g)).toHaveLength(1);
});

test("a bordered list loads back as quoted items", () => {
  expect(richTextDeltaOps(buildRichTextBlocks(ops))).toEqual(ops);
});

test("a blank line between two lists survives", () => {
  const split: DeltaOp[] = [...ops.slice(0, 2), { insert: "\n" }, ...ops.slice(0, 2)];
  const blocks = buildRichTextBlocks(split);
  expect(blocks).toMatchObject([
    {
      elements: [
        { type: "rich_text_list" },
        { elements: [{ text: "\n" }], type: "rich_text_section" },
        { type: "rich_text_list" },
      ],
    },
  ]);
  expect(buildRichTextBlocks(richTextDeltaOps(blocks))).toEqual(blocks);
});

test("the text fallback quotes bordered items", () => {
  expect(mrkdwnText(ops)).toBe("> • a\n• b");
});
