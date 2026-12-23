import { EMOJI_TOKEN_RE } from "@slock/blockkit";
import { narrowByType } from "@slock/core";
import type { Block, ContextBlock, HeaderBlock } from "@slock/types";
import type { DeltaLine } from "./deltaLines";
import { cutHeaderText } from "./headerLimit";
import { headerPlainText } from "./headerText";

export type InsertOp = {
  insert: string | Record<string, unknown>;
  attributes?: Record<string, unknown>;
};

export type LineBlock = {
  format: string;
  shortcut?: { length: number; prefix: RegExp };
  build(line: DeltaLine): Block | undefined;
  load(block: Block): InsertOp[] | undefined;
};

export function emojiTextOps(text: string): InsertOp[] {
  const ops: InsertOp[] = [];
  let last = 0;
  for (const match of text.matchAll(EMOJI_TOKEN_RE)) {
    const index = match.index ?? 0;
    if (index > last) ops.push({ insert: text.slice(last, index) });
    ops.push({ insert: { emoji: { name: match[1] } } });
    last = index + match[0].length;
  }
  if (last < text.length) ops.push({ insert: text.slice(last) });
  return ops;
}

export function textLineOps(text: string, attributes: Record<string, unknown>): InsertOp[] {
  return [...emojiTextOps(text), { attributes, insert: "\n" }];
}

const HEADER_LEVELS: Array<1 | 2 | 3 | 4> = [1, 2, 3, 4];

const header: LineBlock = {
  build: (line) => ({
    level: HEADER_LEVELS.find((level) => level === line.blockAttributes?.header),
    text: { emoji: true, text: cutHeaderText(headerPlainText(line)), type: "plain_text" },
    type: "header",
  }),
  format: "header",
  load(block) {
    const found = narrowByType<Block, HeaderBlock>(block, "header");
    return found && textLineOps(found.text.text, { header: found.level ?? 1 });
  },
};

const context: LineBlock = {
  build: (line) => ({
    elements: [{ text: headerPlainText(line), type: "plain_text" }],
    type: "context",
  }),
  format: "context",
  load(block) {
    const found = narrowByType<Block, ContextBlock>(block, "context");
    if (!found) return;
    const text = found.elements.map((el) => ("text" in el ? el.text : "")).join(" ");
    return textLineOps(text, { context: true });
  },
};

const BUILT_IN: LineBlock[] = [header, context];
const registered: LineBlock[] = [];

export function registerLineBlock(kind: LineBlock) {
  registered.push(kind);
  return () => {
    registered.splice(registered.indexOf(kind), 1);
  };
}

export const lineBlockFormats = () => registered.map((kind) => kind.format);

export const lineBlockShortcuts = (): Array<{
  format: string;
  length: number;
  prefix: RegExp;
  value: true;
}> =>
  registered.flatMap(({ format, shortcut }) =>
    shortcut ? [{ ...shortcut, format, value: true }] : [],
  );

export function buildLineBlock(line: DeltaLine): Block | undefined {
  const kind = [...BUILT_IN, ...registered].find((k) => line.blockAttributes?.[k.format]);
  return kind?.build(line);
}

export function loadLineBlock(block: Block): InsertOp[] | undefined {
  return [...BUILT_IN, ...registered].map((kind) => kind.load(block)).find((ops) => ops);
}
