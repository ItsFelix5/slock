import { isRecord } from "@slock/core";
import { isChannelId, isFileId, isTs, isUserId } from "@slock/slack";
import type {
  CanvasControl,
  CanvasEdit,
  CanvasNode,
  CanvasUpsert,
  LayoutFrame,
} from "@slock/types";

const LINE_KINDS: readonly string[] = [
  "bullet",
  "checklist",
  "code",
  "divider",
  "heading",
  "ordered",
  "paragraph",
];

function isString(value: unknown): value is string {
  return typeof value === "string";
}

function isId(value: unknown, guard: (raw: string) => boolean): boolean {
  return isString(value) && guard(value);
}

function isNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function isFrame(value: unknown): value is LayoutFrame {
  if (!isRecord(value)) return false;
  if (value.kind === "quote") return true;
  if (value.kind === "callout") return Number.isInteger(value.color);
  return (
    value.kind === "columns" &&
    isString(value.id) &&
    Number.isInteger(value.index) &&
    Array.isArray(value.weights) &&
    value.weights.every(isNumber)
  );
}

function hasFrames(value: Record<string, unknown>): boolean {
  return isString(value.id) && Array.isArray(value.frames) && value.frames.every(isFrame);
}

function isCanvasLine(value: Record<string, unknown>): boolean {
  return (
    hasFrames(value) &&
    isString(value.html) &&
    typeof value.checked === "boolean" &&
    Number.isInteger(value.indent) &&
    Number.isInteger(value.level) &&
    isString(value.kind) &&
    LINE_KINDS.includes(value.kind)
  );
}

function isCanvasCard(value: Record<string, unknown>): boolean {
  return (
    hasFrames(value) &&
    isId(value.channelId, isChannelId) &&
    isId(value.ts, isTs) &&
    isString(value.ownerId) &&
    isString(value.url) &&
    typeof value.isMessage === "boolean"
  );
}

function isCanvasFile(value: Record<string, unknown>): boolean {
  return hasFrames(value) && isId(value.fileId, isFileId) && isString(value.permalink);
}

function isThumb(value: unknown): boolean {
  return isRecord(value) && isNumber(value.width) && isNumber(value.height) && isString(value.name);
}

function isCanvasImage(value: Record<string, unknown>): boolean {
  return (
    hasFrames(value) &&
    isId(value.fileId, isFileId) &&
    isString(value.mimetype) &&
    isString(value.name) &&
    isNumber(value.width) &&
    isNumber(value.height) &&
    isNumber(value.weight) &&
    Array.isArray(value.thumbs) &&
    value.thumbs.every(isThumb)
  );
}

function isCell(value: unknown): boolean {
  return isRecord(value) && isString(value.contentId) && isString(value.html);
}

function isRow(value: unknown): boolean {
  return (
    isRecord(value) && isString(value.id) && Array.isArray(value.cells) && value.cells.every(isCell)
  );
}

function isColumn(value: unknown): boolean {
  return isRecord(value) && isString(value.id) && isNumber(value.width);
}

function isCanvasTable(value: Record<string, unknown>): boolean {
  return (
    hasFrames(value) &&
    Array.isArray(value.rows) &&
    value.rows.every(isRow) &&
    Array.isArray(value.columns) &&
    value.columns.every(isColumn)
  );
}

function isCanvasNode(value: unknown): value is CanvasNode {
  if (!isRecord(value)) return false;
  if (value.kind === "card") return isCanvasCard(value);
  if (value.kind === "file") return isCanvasFile(value);
  if (value.kind === "image") return isCanvasImage(value);
  if (value.kind === "table") return isCanvasTable(value);
  if (value.kind === "unknown") return hasFrames(value) && isString(value.text);
  return isCanvasLine(value);
}

function isCanvasControl(value: unknown): value is CanvasControl {
  if (!(isRecord(value) && isString(value.id))) return false;
  if (value.kind === "annotation") return true;
  if (value.kind === "user") return isId(value.userId, isUserId);
  if (value.kind === "channel") return isId(value.channelId, isChannelId);
  if (value.kind === "emoji") return isString(value.name);
  return value.kind === "date" && isNumber(value.ms) && isString(value.label);
}

function isUpsert(value: unknown): value is CanvasUpsert {
  return (
    isRecord(value) && (value.after === null || isString(value.after)) && isCanvasNode(value.node)
  );
}

export function parseCanvasEdit(payload: unknown): CanvasEdit | null {
  if (!isRecord(payload)) return null;
  // Tabs loaded before edits carried a base still send none, and must keep saving.
  const { base = [], controls, deleted, title, upserts } = payload;
  if (!(Array.isArray(base) && base.every(isCanvasNode))) return null;
  if (!(Array.isArray(controls) && controls.every(isCanvasControl))) return null;
  if (!(Array.isArray(deleted) && deleted.every(isString))) return null;
  if (!(Array.isArray(upserts) && upserts.every(isUpsert))) return null;
  if (title !== null && !isString(title)) return null;
  return { base, controls, deleted, title, upserts };
}
