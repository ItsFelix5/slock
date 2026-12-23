import { narrowByType } from "@slock/core";
import type { Block, ContainerBlock, LayoutBlock, RichTextBlock } from "@slock/types";

function withItemChecked(
  block: RichTextBlock,
  listIndex: number,
  itemIndex: number,
  checked: boolean,
) {
  return {
    ...block,
    elements: block.elements.map((sub, index) =>
      index === listIndex && sub.type === "rich_text_list"
        ? {
            ...sub,
            elements: sub.elements.map((item, i) =>
              i === itemIndex ? { ...item, checked } : item,
            ),
          }
        : sub,
    ),
  };
}

export function withChecklistItem(
  blocks: Block[],
  blockId: string,
  listIndex: number,
  itemIndex: number,
  checked: boolean,
): Block[] {
  const recurse = (inner: Block[]) =>
    withChecklistItem(inner, blockId, listIndex, itemIndex, checked);
  return blocks.map((block) => {
    const richText = narrowByType<Block, RichTextBlock>(block, "rich_text");
    if (richText) {
      return richText.block_id === blockId
        ? withItemChecked(richText, listIndex, itemIndex, checked)
        : block;
    }
    const container = narrowByType<Block, ContainerBlock>(block, "container");
    if (container?.child_blocks)
      return { ...container, child_blocks: recurse(container.child_blocks) };
    const layout = narrowByType<Block, LayoutBlock>(block, "layout");
    if (layout) {
      return {
        ...layout,
        rows: layout.rows.map((row) => ({
          items: row.items.map((item) => ({
            ...item,
            block: recurse([item.block])[0] ?? item.block,
          })),
        })),
      };
    }
    return block;
  });
}
