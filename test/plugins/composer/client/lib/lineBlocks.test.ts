import { afterEach, describe, expect, test } from "bun:test";
import type { Block } from "@slock/types";
import type { DeltaOp } from "../../../../../packages/plugins/src/composer/client/lib/deltaLines";
import { mrkdwnText } from "../../../../../packages/plugins/src/composer/client/lib/deltaLines";
import {
  type LineBlock,
  lineBlockFormats,
  lineBlockShortcuts,
  registerLineBlock,
} from "../../../../../packages/plugins/src/composer/client/lib/lineBlocks";
import { buildRichTextBlocks } from "../../../../../packages/plugins/src/composer/client/lib/richTextBuild";
import { richTextDeltaOps } from "../../../../../packages/plugins/src/composer/client/lib/richTextLoad";

const unregister: Array<() => void> = [];
afterEach(() => {
  for (const off of unregister.splice(0)) off();
});

const buttonsLine = (): DeltaOp[] => [
  { insert: "see\n" },
  { attributes: { link: "https://a.test", link_button: true }, insert: "Docs" },
  { insert: " " },
  { attributes: { bold: true, link: "https://b.test", link_button: true }, insert: "Re" },
  { attributes: { link: "https://b.test", link_button: true }, insert: "po" },
  { insert: "\n" },
];

describe("link buttons", () => {
  test("button links leave the text and become one trailing actions block", () => {
    const blocks = buildRichTextBlocks(buttonsLine());
    expect(blocks.map((block) => block.type)).toEqual(["rich_text", "actions"]);
    expect(blocks[1]).toEqual({
      elements: [
        {
          action_id: "link_0",
          text: { emoji: true, text: "Docs", type: "plain_text" },
          type: "button",
          url: "https://a.test",
        },
        {
          action_id: "link_1",
          text: { emoji: true, text: "Repo", type: "plain_text" },
          type: "button",
          url: "https://b.test",
        },
      ],
      type: "actions",
    });
  });

  test("a line holding only buttons produces no text block", () => {
    const blocks = buildRichTextBlocks([
      { attributes: { link: "https://a.test", link_button: true }, insert: "Go" },
      { insert: "\n" },
    ]);
    expect(blocks.map((block) => block.type)).toEqual(["actions"]);
  });

  test("the plain text fallback keeps the button links", () => {
    expect(mrkdwnText(buttonsLine())).toBe(
      "see\n<https://a.test|Docs> <https://b.test|*Re*><https://b.test|po>",
    );
  });

  test("unsafe urls are dropped", () => {
    const blocks = buildRichTextBlocks([
      { attributes: { link: "javascript:alert(1)", link_button: true }, insert: "bad" },
      { insert: "\n" },
    ]);
    expect(blocks.map((block) => block.type)).toEqual(["rich_text"]);
  });

  test("an actions block of url buttons loads back and rebuilds identically", () => {
    const blocks = buildRichTextBlocks(buttonsLine());
    expect(buildRichTextBlocks(richTextDeltaOps(blocks))).toEqual(blocks);
  });

  test("an actions block with a non url button is not loaded", () => {
    const block: Block = {
      elements: [{ action_id: "x", text: { text: "Go", type: "plain_text" }, type: "button" }],
      type: "actions",
    };
    expect(richTextDeltaOps([block]).some((op) => op.attributes?.link_button)).toBe(false);
  });
});

describe("plugin line blocks", () => {
  const callout: LineBlock = {
    build: (line) => ({
      elements: [{ text: line.segments.map((s) => s.text).join(""), type: "plain_text" }],
      type: "context",
    }),
    format: "callout",
    load: () => undefined,
  };

  test("the format and shortcut are exposed while registered", () => {
    const off = registerLineBlock({ ...callout, shortcut: { length: 2, prefix: /^!!$/ } });
    expect(lineBlockFormats()).toEqual(["callout"]);
    expect(lineBlockShortcuts()).toEqual([
      { format: "callout", length: 2, prefix: /^!!$/, value: true },
    ]);
    off();
    expect(lineBlockFormats()).toEqual([]);
  });

  test("a registered kind builds its block from its line attribute", () => {
    unregister.push(registerLineBlock(callout));
    const [block] = buildRichTextBlocks([
      { insert: "heads up" },
      { attributes: { callout: true }, insert: "\n" },
    ]);
    expect(block).toEqual({
      elements: [{ text: "heads up", type: "plain_text" }],
      type: "context",
    });
  });
});
