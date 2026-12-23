import { afterEach, describe, expect, test } from "bun:test";
import { narrowByType } from "@slock/core";
import type { Block, ContainerBlock, RichTextBlock } from "@slock/types";
import { flush } from "solid-js";
import BlockKit from "../../packages/blockkit/src/BlockKit";
import { withChecklistItem } from "../../packages/blockkit/src/checklist";
import { mount, unmountAll } from "../support/dom";

afterEach(unmountAll);

const item = (text: string, checked: boolean) => ({
  checked,
  elements: [{ text, type: "text" as const }],
  type: "rich_text_section" as const,
});

const checklist = (): RichTextBlock => ({
  block_id: "b1",
  elements: [
    {
      checklist: true,
      elements: [item("one", false), item("two", true)],
      style: "bullet",
      type: "rich_text_list",
    },
  ],
  type: "rich_text",
});

const checkedOf = (block: Block | undefined) => {
  const rich = narrowByType<Block, RichTextBlock>(block, "rich_text");
  const list = rich?.elements[0];
  return list?.type === "rich_text_list" ? list.elements.map((entry) => entry.checked) : [];
};

describe("withChecklistItem", () => {
  test("flips one item and leaves the rest", () => {
    const [next] = withChecklistItem([checklist()], "b1", 0, 0, true);
    expect(checkedOf(next)).toEqual([true, true]);
  });

  test("reaches blocks inside containers", () => {
    const container: ContainerBlock = { child_blocks: [checklist()], type: "container" };
    const [next] = withChecklistItem([container], "b1", 0, 1, false);
    const child = narrowByType<Block, ContainerBlock>(next, "container")?.child_blocks?.[0];
    expect(checkedOf(child)).toEqual([false, false]);
  });

  test("ignores other block ids", () => {
    const [next] = withChecklistItem([checklist()], "other", 0, 0, true);
    expect(checkedOf(next)).toEqual([false, true]);
  });
});

describe("checklist rendering", () => {
  test("renders checkboxes without forced strikethrough", () => {
    const root = mount(() => <BlockKit blocks={[checklist()]} />);
    const boxes = root.querySelectorAll<HTMLInputElement>("input[type=checkbox]");
    expect([...boxes].map((box) => box.checked)).toEqual([false, true]);
    expect([...boxes].every((box) => box.disabled)).toBe(true);
    expect(root.querySelector("s, .bk-rt-strike")).toBeNull();
  });

  test("toggling saves the edited blocks once", () => {
    const saved: Block[][] = [];
    const root = mount(() => (
      <BlockKit
        blocks={[checklist()]}
        onBlocksChange={(blocks) => {
          saved.push(blocks);
          return Promise.resolve(true);
        }}
      />
    ));
    const box = root.querySelector<HTMLInputElement>("input[type=checkbox]");
    box?.click();
    flush();
    expect(saved.length).toBe(1);
    expect(checkedOf(saved[0]?.[0])).toEqual([true, true]);
  });

  test("reverts the box when saving fails", async () => {
    const root = mount(() => (
      <BlockKit blocks={[checklist()]} onBlocksChange={() => Promise.resolve(false)} />
    ));
    const box = root.querySelector<HTMLInputElement>("input[type=checkbox]");
    box?.click();
    flush();
    await Promise.resolve();
    await Promise.resolve();
    flush();
    expect(box?.checked).toBe(false);
  });
});
