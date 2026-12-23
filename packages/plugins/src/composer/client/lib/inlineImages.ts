import { defined, narrowByType } from "@slock/core";
import type { Block, ImageBlock } from "@slock/types";
import type Quill from "@slock/ui/editor/quill";
import { uploadAll } from "./attachUpload";
import type { DeltaOp } from "./deltaLines";
import { type ImageValue, imageValue } from "./embedValues";

export const INLINE_IMAGE_TYPE = "application/x-slock-inline-image";

const INLINE_IMAGE_MIME = /^image\/(?:png|jpe?g|gif)$/;
const keys = new WeakMap<File, string>();
const previews = new WeakMap<File, string>();
let keyCount = 0;

export const isInlinable = (file: File) => INLINE_IMAGE_MIME.test(file.type);

export function fileKey(file: File): string {
  let key = keys.get(file);
  if (!key) {
    key = `pending-${++keyCount}`;
    keys.set(file, key);
  }
  return key;
}

export function previewUrl(file: File): string {
  let url = previews.get(file);
  if (!url) {
    url = URL.createObjectURL(file);
    previews.set(file, url);
  }
  return url;
}

export function releasePreview(file: File) {
  const url = previews.get(file);
  if (!url) return;
  URL.revokeObjectURL(url);
  previews.delete(file);
}

export function insertInlineImage(quill: Quill, index: number, file: File) {
  const value: ImageValue = { key: fileKey(file), name: file.name, src: previewUrl(file) };
  quill.insertEmbed(index, "inlineImage", value, "user");
  quill.setSelection(index + 1, 0, "silent");
}

export function inlineImageKeys(ops: readonly DeltaOp[]): Set<string> {
  const found = new Set<string>();
  for (const op of ops) {
    if (typeof op.insert !== "object") continue;
    const key = imageValue(op.insert.inlineImage)?.key;
    if (key) found.add(key);
  }
  return found;
}

export function inlineImageBlock(value: ImageValue): ImageBlock {
  return value.id
    ? { alt_text: value.name, slack_file: { id: value.id }, type: "image" }
    : { alt_text: value.name, block_id: value.key, type: "image" };
}

function pendingImage(block: Block): ImageBlock | undefined {
  const image = narrowByType<Block, ImageBlock>(block, "image");
  return image && !image.slack_file && image.block_id ? image : undefined;
}

export const withoutPendingImages = (blocks: Block[]) =>
  blocks.filter((block) => !pendingImage(block));

export function splitInline(blocks: Block[], files: File[]) {
  const wanted = new Set(blocks.flatMap((block) => pendingImage(block)?.block_id ?? []));
  const inline = files.filter((file) => wanted.has(fileKey(file)));
  return { attached: files.filter((file) => !wanted.has(fileKey(file))), inline };
}

export async function resolveInlineImages(blocks: Block[], files: File[]): Promise<Block[]> {
  const { inline } = splitInline(blocks, files);
  const saved = await uploadAll(inline);
  const idByKey = new Map(inline.map((file, index) => [fileKey(file), defined(saved[index]).id]));
  return blocks.flatMap((block) => {
    const image = pendingImage(block);
    if (!image) return [block];
    const id = idByKey.get(image.block_id ?? "");
    return id ? [{ alt_text: image.alt_text, slack_file: { id }, type: "image" as const }] : [];
  });
}
