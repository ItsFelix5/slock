import { BLOCKS_CLIPBOARD_TYPE, stripTrackingParams } from "@slock/blockkit";
import { escapeRegExp } from "@slock/core";
import { service } from "@slock/core/solid";
import { resolvedEmojiName } from "@slock/plugins/emoji/client/api/emojiAutoconvert";
import { decodeTextEntities, isChannelId, isUserId } from "@slock/slack";
import type { Block } from "@slock/types";
import { INLINE_MARKS } from "@slock/ui/editor/formats";
import {
  DELTA_CLIPBOARD_TYPE,
  type Op,
  type ProseEditor,
  pasteOps,
  type TextEditor,
} from "@slock/ui/editor/prose";
import { linkMentionValue, stripLeadingAt } from "../../lib/mentions";
import { insertRichTextAt, richTextDeltaOps } from "../../lib/richTextLoad";
import { suggestionText } from "./suggestionController";
import type { SuggestItem, SuggestState } from "./suggestTypes";

const titles = service("titles");
const usersStore = service("users");

const usergroups = service("usergroups");

const MENTION_TOKEN_RE =
  /<@([A-Z0-9]+)>|<#([A-Z0-9]+)(?:\|([^>]*))?>|<!(channel|here)>|<!subteam\^([A-Z0-9]+)(?:\|([^>]*))?>|:([a-zA-Z0-9_+'-]+):|<!date\^(\d+)\^([^|^>]+)\|([^>]*)>|<([^<>@#!][^<>]*)>/g;

const INLINE_TOKEN_RE = new RegExp(
  INLINE_MARKS.map(([char]) => {
    const escaped = escapeRegExp(char);
    return `${escaped}([^${escaped}\\n]+)${escaped}`;
  }).join("|"),
  "g",
);

function inlineOps(text: string): Op[] {
  const ops: Op[] = [];
  const push = (segment: string, attributes?: Record<string, unknown>) => {
    if (segment) ops.push({ attributes, insert: decodeTextEntities(segment) });
  };
  let lastIndex = 0;
  for (const match of text.matchAll(INLINE_TOKEN_RE)) {
    const index = match.index ?? 0;
    push(text.slice(lastIndex, index));
    const groupIndex = match.slice(1).findIndex((group) => group !== undefined);
    const format = INLINE_MARKS[groupIndex]?.[1];
    push(match[groupIndex + 1] ?? "", format ? { [format]: true } : undefined);
    lastIndex = index + match[0].length;
  }
  push(text.slice(lastIndex));
  return ops;
}

function lineOps(text: string, onUnresolvedUser?: (id: string) => void): Op[] {
  const ops: Op[] = [];
  let lastIndex = 0;
  const embed = (kind: string, value: object) => ops.push({ insert: { [kind]: value } });
  for (const match of text.matchAll(MENTION_TOKEN_RE)) {
    const [
      whole,
      userId,
      channelId,
      channelLabel,
      broadcastRange,
      usergroupId,
      usergroupLabel,
      emojiName,
      dateTs,
      dateFormat,
      dateFallback,
      linkToken,
    ] = match;
    const index = match.index ?? 0;
    ops.push(...inlineOps(text.slice(lastIndex, index)));
    if (userId) {
      const user = isUserId(userId) ? usersStore.userById(userId) : undefined;
      if (!user) onUnresolvedUser?.(userId);
      embed("mention", { id: userId, kind: "user", name: user?.name ?? userId });
    } else if (channelId && isChannelId(channelId)) {
      embed("mention", {
        id: channelId,
        kind: "channel",
        name: channelLabel || titles.title(channelId),
      });
    } else if (broadcastRange) {
      embed("mention", { id: broadcastRange, kind: "special", name: broadcastRange });
    } else if (usergroupId) {
      const name = stripLeadingAt(
        usergroupLabel || usergroups.usergroupById(usergroupId)?.name || "",
      );
      embed("mention", { id: usergroupId, kind: "usergroup", name: name || usergroupId });
    } else if (emojiName && resolvedEmojiName(emojiName)) {
      embed("emoji", { name: emojiName });
    } else if (dateTs && dateFormat) {
      embed("date", { fallback: dateFallback ?? "", format: dateFormat, ts: Number(dateTs) });
    } else if (linkToken) {
      const pipeIndex = linkToken.indexOf("|");
      const url = decodeTextEntities(pipeIndex === -1 ? linkToken : linkToken.slice(0, pipeIndex));
      const label = decodeTextEntities(
        pipeIndex === -1 ? linkToken : linkToken.slice(pipeIndex + 1),
      );
      const mention = linkMentionValue(url, label);
      if (mention) embed("mention", mention);
      else ops.push({ attributes: { link: url }, insert: label });
    } else {
      ops.push(...inlineOps(whole));
    }
    lastIndex = index + whole.length;
  }
  ops.push(...inlineOps(text.slice(lastIndex)));
  return ops;
}

export function mrkdwnOps(text: string, onUnresolvedUser?: (id: string) => void): Op[] {
  const lines = text.split("\n");
  return lines.flatMap((line, i): Op[] => [
    ...(line === "---" ? [{ insert: { divider: true } }] : lineOps(line, onUnresolvedUser)),
    ...(i < lines.length - 1 ? [{ insert: "\n" }] : []),
  ]);
}

export function loadMrkdwnIntoEditor(
  editor: ProseEditor,
  text: string,
  onUnresolvedUser?: (id: string) => void,
): void {
  editor.setOps([...mrkdwnOps(text, onUnresolvedUser), { insert: "\n" }]);
}

const BARE_URL_RE = /^https?:\/\/\S+$/;

function pasteUrl(editor: ProseEditor, event: ClipboardEvent): boolean {
  const pasted = event.clipboardData?.getData("text/plain").trim() ?? "";
  // Editor copies carry exact contents, which a copied link mention must keep.
  if (event.clipboardData?.types.includes(DELTA_CLIPBOARD_TYPE)) return false;
  if (!BARE_URL_RE.test(pasted)) return false;
  const cleaned = service("composer").cleanPastedLinks() ? stripTrackingParams(pasted) : pasted;
  const selection = editor.getSelection(true) ?? { index: editor.getLength() - 1, length: 0 };
  const mention = selection.length ? undefined : linkMentionValue(cleaned, cleaned);
  if (mention) {
    editor.replaceOps(selection.index, 0, [{ insert: { mention } }]);
    return true;
  }
  if (cleaned === pasted) return false;
  if (selection.length) {
    editor.formatText(selection.index, selection.length, { link: cleaned }, "user");
    editor.setSelection(selection.index + selection.length, 0, "silent");
    return true;
  }
  editor.replaceOps(selection.index, 0, [{ insert: cleaned }]);
  return true;
}

export function pasteBlocksClipboard(
  editor: ProseEditor,
  event: ClipboardEvent,
  onUnresolvedUser?: (id: string) => void,
): boolean {
  const json = event.clipboardData?.getData(BLOCKS_CLIPBOARD_TYPE);
  if (!json) return pasteUrl(editor, event);
  const blocks: Block[] = JSON.parse(json);
  const selection = editor.getSelection(true) ?? { index: editor.getLength() - 1, length: 0 };
  const ops = richTextDeltaOps(blocks, onUnresolvedUser);
  const last = ops.at(-1);
  if (last?.insert === "\n" && !last.attributes) ops.pop();
  pasteOps(editor, selection, ops);
  return true;
}

export function insertSuggestionAt(
  editor: TextEditor,
  start: number,
  deleteCount: number,
  item: SuggestItem,
  kind: SuggestState["kind"],
): number {
  if (item.kind === "template") {
    return insertRichTextAt(editor, start, deleteCount, item.blocks);
  }
  if (
    item.kind === "channel" ||
    item.kind === "special" ||
    item.kind === "usergroup" ||
    item.kind === "user"
  ) {
    const embedKind = item.kind === "user" && kind === "userlink" ? "userlink" : item.kind;
    const mention = { id: item.id, kind: embedKind, name: item.name };
    return editor.replaceOps(start, deleteCount, [{ insert: { mention } }, { insert: " " }]);
  }
  if (item.kind === "emoji") {
    return editor.replaceOps(start, deleteCount, [
      { insert: { emoji: { name: item.name } } },
      { insert: " " },
    ]);
  }
  return editor.replaceOps(start, deleteCount, mrkdwnOps(suggestionText(item)));
}
