import type Quill from "@slock/ui/editor/quill";
import { createMemo } from "solid-js";
import type { DeltaOp } from "./deltaLines";
import { fileKey, INLINE_IMAGE_TYPE, inlineImageKeys, insertInlineImage } from "./inlineImages";

export function createInlineImages(
  files: () => File[],
  ops: () => DeltaOp[],
  getQuill: () => Quill | undefined,
) {
  const keys = createMemo(() => inlineImageKeys(ops()));

  const insert = (file: File, at?: number) => {
    const quill = getQuill();
    if (!quill) return;
    insertInlineImage(quill, at ?? quill.selection.savedRange.index, file);
    quill.focus();
  };

  const indexAt = (quill: Quill, x: number, y: number) => {
    const caret = document.caretPositionFromPoint(x, y);
    if (!(caret && quill.root.contains(caret.offsetNode))) return quill.getLength() - 1;
    const range = document.createRange();
    range.setStart(caret.offsetNode, caret.offset);
    const selection = window.getSelection();
    selection?.removeAllRanges();
    selection?.addRange(range);
    return quill.getSelection(true).index;
  };

  const drop = (e: DragEvent) => {
    const key = e.dataTransfer?.getData(INLINE_IMAGE_TYPE);
    const quill = getQuill();
    if (!(key && quill)) return false;
    const file = files().find((candidate) => fileKey(candidate) === key);
    if (file) insert(file, indexAt(quill, e.clientX, e.clientY));
    return true;
  };

  return { drop, insert, keys };
}
