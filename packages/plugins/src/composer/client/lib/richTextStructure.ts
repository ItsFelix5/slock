import { narrowByType } from "@slock/core";
import type { Block, ContainerBlock, LayoutBlock, RichTextBlock } from "@slock/types";
import type { DeltaLine } from "./deltaLines";
import { cutHeaderText } from "./headerLimit";
import { headerPlainText } from "./headerText";

const LAYOUT_LABEL = "Columns";
const MAX_ITEMS_PER_ROW = 3;

type BuildLines = (lines: readonly DeltaLine[]) => Block[];

const isColumnBreak = (line: DeltaLine) =>
  line.segments.length === 1 && !!line.segments[0]?.embed?.columnBreak;

function splitColumns(lines: readonly DeltaLine[]): DeltaLine[][] {
  const columns: DeltaLine[][] = [[]];
  for (const line of lines) {
    if (isColumnBreak(line)) columns.push([]);
    else columns.at(-1)?.push(line);
  }
  return columns;
}

function columnBlock(blocks: Block[]): RichTextBlock {
  const elements = blocks.flatMap(
    (block) => narrowByType<Block, RichTextBlock>(block, "rich_text")?.elements ?? [],
  );
  return {
    elements: elements.length
      ? elements
      : [{ elements: [{ text: "", type: "text" }], type: "rich_text_section" }],
    type: "rich_text",
  };
}

function layoutOf(columns: RichTextBlock[]): LayoutBlock {
  const rows: LayoutBlock["rows"] = [];
  for (let start = 0; start < columns.length; start += MAX_ITEMS_PER_ROW) {
    rows.push({
      items: columns.slice(start, start + MAX_ITEMS_PER_ROW).map((block) => ({ block })),
    });
  }
  return { is_label_visible: false, label: LAYOUT_LABEL, rows, type: "layout" };
}

function columnBlocks(lines: readonly DeltaLine[], build: BuildLines): Block[] {
  const columns = splitColumns(lines);
  if (columns.length === 1) return build(lines);
  return [layoutOf(columns.map((column) => columnBlock(build(column))))];
}

function containerOf(title: string, children: Block[]): ContainerBlock {
  return {
    child_blocks: children,
    is_collapsible: true,
    title: { emoji: true, text: cutHeaderText(title), type: "plain_text" },
    type: "container",
  };
}

export function structuredBlocks(lines: readonly DeltaLine[], build: BuildLines): Block[] {
  const at = lines.findIndex((line) => !!line.blockAttributes?.container);
  const titleLine = lines[at];
  const title = titleLine ? headerPlainText(titleLine).trim() : "";
  if (!(titleLine && title)) return columnBlocks(lines, build);
  return [
    ...(at ? columnBlocks(lines.slice(0, at), build) : []),
    containerOf(title, columnBlocks(lines.slice(at + 1), build)),
  ];
}
