import type { ProseEditor } from "@slock/ui/editor/prose";
import { createMemo } from "solid-js";
import type { DeltaOp } from "./deltaLines";
import { fileKey, INLINE_IMAGE_TYPE, inlineImageKeys, insertInlineImage } from "./inlineImages";

export function createInlineImages(
  files: () => File[],
  ops: () => DeltaOp[],
  getEditor: () => ProseEditor | undefined,
) {
  const keys = createMemo(() => inlineImageKeys(ops()));

  const insert = (file: File, at?: number) => {
    const editor = getEditor();
    if (!editor) return;
    insertInlineImage(editor, at ?? editor.selectionRange().index, file);
    editor.focus();
  };

  const drop = (e: DragEvent) => {
    const key = e.dataTransfer?.getData(INLINE_IMAGE_TYPE);
    const editor = getEditor();
    if (!(key && editor)) return false;
    const file = files().find((candidate) => fileKey(candidate) === key);
    if (file) insert(file, editor.indexAtPoint(e.clientX, e.clientY) ?? editor.getLength() - 1);
    return true;
  };

  return { drop, insert, keys };
}
