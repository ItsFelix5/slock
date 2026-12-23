import { parseSlackPermalink } from "@slock/plugins/message-links/client/api/slackPermalink";
import type { Block, RichTextInlineElement, RichTextStyle, RichTextSubBlock } from "@slock/types";
import { INLINE_STYLE_FORMATS } from "@slock/ui/editor/inlineFormats";
import { parseTagColor } from "@slock/ui/tag/tagColors";
import {
  type DeltaLine,
  type DeltaOp,
  type DeltaSegment,
  deltaLines,
  splitLinkButtons,
} from "./deltaLines";
import { userlinkUrl } from "./embedValues";
import { inlineImageBlock } from "./inlineImages";
import { buildLineBlock } from "./lineBlocks";
import { linkButtonsBlock } from "./linkButtons";
import { collapseLeadingMessageLink } from "./replyLinkBlocks";
import { structuredBlocks } from "./richTextStructure";

function styleFromAttrs(
  attrs: Record<string, unknown> | undefined,
  forceBold: boolean,
): RichTextStyle | undefined {
  const style: RichTextStyle = {};
  for (const key of INLINE_STYLE_FORMATS) if (attrs?.[key]) style[key] = true;
  if (forceBold) style.bold = true;
  return Object.keys(style).length ? style : undefined;
}

function segmentElements(segment: DeltaSegment, forceBold: boolean): RichTextInlineElement[] {
  const { embed } = segment;
  if (embed?.mention) {
    if (embed.mention.kind === "special") {
      const range = embed.mention.id;
      return range === "channel" || range === "here" ? [{ range, type: "broadcast" }] : [];
    }
    if (embed.mention.kind === "usergroup") {
      return [{ type: "usergroup", usergroup_id: embed.mention.id }];
    }
    if (embed.mention.kind === "userlink") {
      const url = userlinkUrl(embed.mention.id);
      const text = `@${embed.mention.name}`;
      return [url ? { text, type: "link", url } : { text, type: "text" }];
    }
    if (embed.mention.kind === "messagelink") {
      const target = parseSlackPermalink(embed.mention.id);
      return [
        target
          ? {
              channel_id: target.channelId,
              message_ts: target.messageTs,
              text: embed.mention.id,
              thread_ts: target.threadTs,
              type: "message_mention",
              url: embed.mention.id,
            }
          : { type: "link", url: embed.mention.id },
      ];
    }
    return [
      embed.mention.kind === "user"
        ? { type: "user", user_id: embed.mention.id }
        : { channel_id: embed.mention.id, type: "channel" },
    ];
  }
  if (embed?.emoji) return [{ name: embed.emoji, type: "emoji" }];
  if (embed?.date) {
    return [
      {
        fallback: embed.date.fallback || undefined,
        format: embed.date.format,
        timestamp: embed.date.ts,
        type: "date",
      },
    ];
  }

  const style = styleFromAttrs(segment.attributes, forceBold);
  const link = segment.attributes?.link;
  if (typeof link === "string") return [{ style, text: segment.text, type: "link", url: link }];
  const tag = parseTagColor(segment.attributes?.tag);
  if (tag) return [{ color: tag, style, text: segment.text, type: "tag" }];
  return [{ style, text: segment.text, type: "text" }];
}

function listKindOf(value: unknown): "bullet" | "ordered" | undefined {
  if (value === "ordered") return "ordered";
  return value === "bullet" || value === "checked" || value === "unchecked" ? "bullet" : undefined;
}

function lineElements(line: DeltaLine, forceBold = false): RichTextInlineElement[] {
  return line.segments.flatMap((segment) => segmentElements(segment, forceBold));
}

const NEWLINE: RichTextInlineElement = { text: "\n", type: "text" };

function joinLines(lines: RichTextInlineElement[][]): RichTextInlineElement[] {
  return lines.flatMap((line, index) => (index ? [NEWLINE, ...line] : line));
}

const isBlockEmbed = (segment: DeltaSegment) =>
  !!(segment.embed?.divider || segment.embed?.image || segment.embed?.columnBreak);

function splitLineOnBlockEmbeds(line: DeltaLine): DeltaLine[] {
  if (!line.segments.some(isBlockEmbed)) return [line];
  const lines: DeltaLine[] = [];
  let run: DeltaSegment[] = [];
  const flushRun = () => {
    if (run.length) lines.push({ blockAttributes: line.blockAttributes, segments: run });
    run = [];
  };
  for (const segment of line.segments) {
    if (isBlockEmbed(segment)) {
      flushRun();
      lines.push({ blockAttributes: undefined, segments: [segment] });
    } else {
      run.push(segment);
    }
  }
  flushRun();
  return lines;
}

function linesToBlocks(lines: readonly DeltaLine[]): Block[] {
  const blocks: Block[] = [];
  const elements: RichTextSubBlock[] = [];
  let plainRun: RichTextInlineElement[][] = [];
  let codeLines: string[] | null = null;
  let quoteRun: RichTextInlineElement[][] | null = null;
  let list: {
    border: number;
    indent: number;
    offset: number;
    style: "bullet" | "ordered";
    checklist: boolean;
    items: { elements: RichTextInlineElement[]; checked: boolean }[];
  } | null = null;
  let itemCounts: number[] = [];

  const flushPlain = () => {
    if (!plainRun.length) return;
    // A section's last newline does not render, so a final blank line needs one more.
    if (!plainRun.at(-1)?.length) plainRun.push([]);
    elements.push({ elements: joinLines(plainRun), type: "rich_text_section" });
    plainRun = [];
  };
  const flushCode = () => {
    if (codeLines === null) return;
    elements.push({
      elements: [{ text: codeLines.join("\n"), type: "text" }],
      type: "rich_text_preformatted",
    });
    codeLines = null;
  };
  const flushQuote = () => {
    if (quoteRun === null) return;
    const quoted = joinLines(quoteRun);
    elements.push({
      elements: quoted.length ? quoted : [{ text: "", type: "text" }],
      type: "rich_text_quote",
    });
    quoteRun = null;
  };
  const flushList = () => {
    if (!list) return;
    elements.push({
      elements: list.items.map((item) => ({
        ...(list?.checklist ? { checked: item.checked } : {}),
        elements: item.elements,
        type: "rich_text_section",
      })),
      ...(list.checklist ? { checklist: true } : {}),
      ...(list.indent ? { indent: list.indent } : {}),
      ...(list.offset ? { offset: list.offset } : {}),
      ...(list.border ? { border: list.border } : {}),
      style: list.style,
      type: "rich_text_list",
    });
    list = null;
  };
  const endLists = () => {
    flushList();
    itemCounts = [];
  };
  const flushRichText = () => {
    if (!elements.length) return;
    blocks.push({ elements: elements.splice(0), type: "rich_text" });
  };

  for (const line of lines) {
    const attrs = line.blockAttributes;
    const blockEmbed = line.segments.length === 1 ? line.segments[0]?.embed : undefined;

    if (blockEmbed?.divider || blockEmbed?.image) {
      flushPlain();
      flushQuote();
      endLists();
      flushCode();
      flushRichText();
      blocks.push(blockEmbed.image ? inlineImageBlock(blockEmbed.image) : { type: "divider" });
      continue;
    }

    const lineBlock = buildLineBlock(line);
    if (lineBlock) {
      flushPlain();
      flushQuote();
      endLists();
      flushCode();
      flushRichText();
      blocks.push(lineBlock);
      continue;
    }

    if (attrs?.["code-block"]) {
      flushPlain();
      flushQuote();
      endLists();
      codeLines ??= [];
      codeLines.push(line.segments.map((s) => s.text).join(""));
      continue;
    }
    flushCode();

    const listKind = listKindOf(attrs?.list);
    if (attrs && listKind) {
      flushPlain();
      flushQuote();
      const indent = Number(attrs.indent ?? 0);
      const border = attrs.blockquote ? 1 : 0;
      const checklist = attrs.list === "checked" || attrs.list === "unchecked";
      if (
        list &&
        (list.style !== listKind ||
          list.checklist !== checklist ||
          list.indent !== indent ||
          list.border !== border)
      )
        flushList();
      if (!list) {
        itemCounts.length = indent + 1;
        const offset: number =
          listKind === "ordered" ? Number(attrs.listOffset ?? itemCounts[indent] ?? 0) : 0;
        itemCounts[indent] = offset;
        list = { border, checklist, indent, items: [], offset, style: listKind };
      }
      list.items.push({ checked: attrs.list === "checked", elements: lineElements(line) });
      if (listKind === "ordered") itemCounts[indent] = (itemCounts[indent] ?? 0) + 1;
      continue;
    }
    endLists();

    if (attrs?.blockquote) {
      flushPlain();
      quoteRun ??= [];
      quoteRun.push(lineElements(line));
      continue;
    }
    flushQuote();

    plainRun.push(lineElements(line));
  }
  flushCode();
  flushQuote();
  flushList();
  flushPlain();
  flushRichText();

  if (!blocks.length) {
    blocks.push({
      elements: [{ elements: [{ text: "", type: "text" }], type: "rich_text_section" }],
      type: "rich_text",
    });
  }

  return blocks;
}

export function buildRichTextBlocks(ops: readonly DeltaOp[]): Block[] {
  const { buttons, lines } = splitLinkButtons(deltaLines(ops).flatMap(splitLineOnBlockEmbeds));
  const actions = linkButtonsBlock(buttons);
  if (actions && !lines.length) return [actions];
  const blocks = collapseLeadingMessageLink(structuredBlocks(lines, linesToBlocks));
  return actions ? [...blocks, actions] : blocks;
}
