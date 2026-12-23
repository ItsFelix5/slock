import { narrowByType } from "@slock/core";
import type { Block, ContainerBlock, HeaderBlock, LayoutBlock, RichTextBlock } from "@slock/types";
import { richTextBlocksToPlainText } from "../richText/plainText";
import { getCachedWorkspaceDomain } from "./account";

function previewParts(blocks: readonly Block[] | undefined, domain: string | null): string[] {
  return (blocks ?? []).flatMap((block) => {
    const richText = narrowByType<Block, RichTextBlock>(block, "rich_text");
    if (richText) return [richTextBlocksToPlainText([richText], domain)];
    const header = narrowByType<Block, HeaderBlock>(block, "header");
    if (header) return [header.text.text];
    const container = narrowByType<Block, ContainerBlock>(block, "container");
    if (container)
      return [container.title?.text ?? "", ...previewParts(container.child_blocks, domain)];
    const layout = narrowByType<Block, LayoutBlock>(block, "layout");
    if (layout)
      return layout.rows.flatMap((row) =>
        row.items.flatMap((item) => previewParts([item.block], domain)),
      );
    return [];
  });
}

export function blockPreviewText(blocks: readonly Block[] | undefined): string {
  return previewParts(blocks, getCachedWorkspaceDomain()).join("\n").trim();
}
