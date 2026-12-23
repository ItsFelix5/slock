import { safeMediaUrl } from "@slock/blockkit";
import { narrowByType } from "@slock/core";
import { service } from "@slock/core/solid";
import {
  ifPresent,
  isChannelId,
  isRichTextSubBlock,
  messageMentionUrl,
  parseUserId,
} from "@slock/slack";
import { getCachedWorkspaceDomain } from "@slock/slack/client";
import type {
  Block,
  ContainerBlock,
  ImageBlock,
  LayoutBlock,
  RichTextBlock,
  RichTextInlineElement,
  RichTextStyle,
  RichTextSubBlock,
} from "@slock/types";
import { INLINE_STYLE_FORMATS } from "@slock/ui/editor/inlineFormats";
import type Quill from "@slock/ui/editor/quill";
import { Delta } from "@slock/ui/editor/quill";
import { emojiTextOps, type InsertOp, loadLineBlock } from "./lineBlocks";
import { loadLinkButtons } from "./linkButtons";
import { linkMentionValue, stripLeadingAt } from "./quillMentions";

const titles = service("titles");
const usersStore = service("users");

const usergroups = service("usergroups");

function styleToFormat(style: RichTextStyle | undefined): Record<string, true> {
  const format: Record<string, true> = {};
  for (const key of INLINE_STYLE_FORMATS) if (style?.[key]) format[key] = true;
  return format;
}

function inlineOps(
  elements: (RichTextInlineElement | RichTextSubBlock)[],
  onUnresolvedUser?: (id: string) => void,
): InsertOp[] {
  const ops: InsertOp[] = [];
  for (const el of elements) {
    if (isRichTextSubBlock(el)) continue;
    if (el.type === "text" || el.type === "tag") {
      if (!el.text) continue;
      const attributes: Record<string, unknown> = styleToFormat(el.style);
      if (el.type === "tag") attributes.tag = el.color ?? "gray";
      ops.push(
        Object.keys(attributes).length ? { attributes, insert: el.text } : { insert: el.text },
      );
    } else if (el.type === "user") {
      const userId = parseUserId(el.user_id);
      const user = usersStore.userById(userId);
      if (!user) onUnresolvedUser?.(userId);
      ops.push({
        insert: { mention: { id: userId, kind: "user", name: user?.name ?? userId } },
      });
    } else if (el.type === "channel") {
      ops.push({
        insert: {
          mention: {
            id: el.channel_id,
            kind: "channel",
            name: isChannelId(el.channel_id) ? titles.title(el.channel_id) : el.channel_id,
          },
        },
      });
    } else if (el.type === "usergroup") {
      ops.push({
        insert: {
          mention: {
            id: el.usergroup_id,
            kind: "usergroup",
            name: stripLeadingAt(
              usergroups.usergroupById(el.usergroup_id)?.name ?? el.usergroup_id,
            ),
          },
        },
      });
    } else if (el.type === "emoji") {
      ops.push({ insert: { emoji: { name: el.name } } });
    } else if (el.type === "date") {
      ops.push({
        insert: { date: { fallback: el.fallback ?? "", format: el.format, ts: el.timestamp } },
      });
    } else if (el.type === "broadcast") {
      ops.push(
        el.range === "channel" || el.range === "here"
          ? { insert: { mention: { id: el.range, kind: "special", name: el.range } } }
          : { insert: `@${el.range}` },
      );
    } else if (el.type === "message_mention") {
      const url = messageMentionUrl(el, getCachedWorkspaceDomain());
      const mention = linkMentionValue(url, url, ifPresent(parseUserId, el.author_id));
      ops.push({ insert: mention ? { mention } : url });
    } else if (el.type === "link") {
      const mention = linkMentionValue(el.url, el.text || el.url);
      if (mention) {
        ops.push({ insert: { mention } });
      } else {
        const attributes = { ...styleToFormat(el.style), link: el.url };
        ops.push({ attributes, insert: el.text || el.url });
      }
    } else if ("text" in el && typeof el.text === "string" && el.text) {
      ops.push({ insert: el.text });
    }
  }
  return ops;
}

function pushLine(
  ops: InsertOp[],
  elements: (RichTextInlineElement | RichTextSubBlock)[],
  blockAttrs?: Record<string, unknown>,
  onUnresolvedUser?: (id: string) => void,
) {
  for (const op of inlineOps(elements, onUnresolvedUser)) {
    if (!blockAttrs || typeof op.insert !== "string" || !op.insert.includes("\n")) {
      ops.push(op);
      continue;
    }
    const parts = op.insert.split("\n");
    parts.forEach((part, index) => {
      if (part)
        ops.push(op.attributes ? { attributes: op.attributes, insert: part } : { insert: part });
      if (index < parts.length - 1) ops.push({ attributes: blockAttrs, insert: "\n" });
    });
  }
  ops.push(blockAttrs ? { attributes: blockAttrs, insert: "\n" } : { insert: "\n" });
}

function withoutFinalNewline(elements: RichTextInlineElement[]): RichTextInlineElement[] {
  const last = elements.at(-1);
  if (last?.type !== "text" || !last.text.endsWith("\n")) return elements;
  return [...elements.slice(0, -1), { ...last, text: last.text.slice(0, -1) }];
}

function pushDivider(ops: InsertOp[]) {
  ops.push({ insert: { divider: true } }, { insert: "\n" });
}

function pushBlocks(
  ops: InsertOp[],
  blocks: readonly Block[],
  onUnresolvedUser?: (id: string) => void,
) {
  for (const block of blocks) {
    const container = narrowByType<Block, ContainerBlock>(block, "container");
    if (container) {
      ops.push(...emojiTextOps(container.title?.text ?? ""));
      ops.push({ attributes: { container: true }, insert: "\n" });
      pushBlocks(ops, container.child_blocks ?? [], onUnresolvedUser);
      continue;
    }
    const layout = narrowByType<Block, LayoutBlock>(block, "layout");
    if (layout) {
      const columns = layout.rows.flatMap((row) => row.items.map((item) => item.block));
      columns.forEach((column, index) => {
        if (index) ops.push({ insert: { columnBreak: true } });
        pushBlocks(ops, [column], onUnresolvedUser);
      });
      continue;
    }
    const lineOps = loadLineBlock(block) ?? loadLinkButtons(block);
    if (lineOps) {
      ops.push(...lineOps);
      continue;
    }
    if (block.type === "divider") {
      pushDivider(ops);
      continue;
    }
    const image = narrowByType<Block, ImageBlock>(block, "image");
    if (image) {
      const src = safeMediaUrl(image.image_url ?? image.slack_file?.url);
      if (image.slack_file?.id && src) {
        ops.push({
          insert: { inlineImage: { id: image.slack_file.id, name: image.alt_text, src } },
        });
      }
      continue;
    }
    const richText = narrowByType<Block, RichTextBlock>(block, "rich_text");
    if (!richText) continue;
    for (const sub of richText.elements) {
      if (sub.type === "rich_text_section")
        pushLine(ops, withoutFinalNewline(sub.elements), undefined, onUnresolvedUser);
      else if (sub.type === "rich_text_preformatted")
        pushLine(ops, sub.elements, { "code-block": true }, onUnresolvedUser);
      else if (sub.type === "rich_text_quote")
        pushLine(ops, sub.elements, { blockquote: true }, onUnresolvedUser);
      else if (sub.type === "rich_text_divider") pushDivider(ops);
      else if (sub.type === "rich_text_list") {
        sub.elements.forEach((item, index) => {
          const attributes = {
            ...(sub.indent ? { indent: sub.indent } : {}),
            ...(index === 0 && sub.offset ? { listOffset: sub.offset } : {}),
            ...(sub.border ? { blockquote: true } : {}),
          };
          const list = sub.checklist ? (item.checked ? "checked" : "unchecked") : sub.style;
          pushLine(ops, item.elements, { list, ...attributes }, onUnresolvedUser);
        });
      }
    }
  }
}

export function richTextDeltaOps(
  blocks: readonly Block[],
  onUnresolvedUser?: (id: string) => void,
): InsertOp[] {
  const ops: InsertOp[] = [];
  pushBlocks(ops, blocks, onUnresolvedUser);
  if (typeof ops.at(-1)?.insert !== "string") ops.push({ insert: "\n" });
  return ops;
}

export function loadRichTextIntoQuill(
  quill: Quill,
  blocks: readonly Block[],
  onUnresolvedUser?: (id: string) => void,
): void {
  const ops = richTextDeltaOps(blocks, onUnresolvedUser);
  quill.setContents(new Delta(ops.length ? ops : [{ insert: "\n" }]));
}

export function insertRichTextAt(
  quill: Quill,
  start: number,
  deleteCount: number,
  blocks: readonly Block[],
  onUnresolvedUser?: (id: string) => void,
): number {
  const ops = richTextDeltaOps(blocks, onUnresolvedUser);
  const insertDelta = new Delta(ops.length ? ops : [{ insert: "\n" }]);
  quill.updateContents(new Delta().retain(start).delete(deleteCount).concat(insertDelta), "user");
  const length = ops.reduce(
    (n, op) => n + (typeof op.insert === "string" ? op.insert.length : 1),
    0,
  );
  const end = start + length;
  quill.setSelection(end, 0);
  return end;
}
