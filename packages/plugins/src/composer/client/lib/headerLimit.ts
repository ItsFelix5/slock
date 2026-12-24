import type { ProseEditor } from "@slock/ui/editor/prose";

export const HEADER_MAX_LENGTH = 150;

const HIGH_SURROGATE_RE = /^[\uD800-\uDBFF]$/;

export function cutHeaderText(text: string): string {
  const cut = text.slice(0, HEADER_MAX_LENGTH);
  return HIGH_SURROGATE_RE.test(cut.slice(-1)) ? cut.slice(0, -1) : cut;
}

export function wireHeaderLimit(editor: ProseEditor) {
  return editor.onChange((source) => {
    if (source !== "user") return;
    const index = editor.getSelection()?.index;
    if (index === undefined) return;
    const line = editor.getLine(index);
    if (!line?.attributes.header) return;
    const lineEnd = line.index + line.length - 1;
    const lastKept = line.index + HEADER_MAX_LENGTH - 1;
    const keepsHalfPair = HIGH_SURROGATE_RE.test(editor.getText(lastKept, 1));
    const cut = keepsHalfPair ? lastKept : lastKept + 1;
    if (lineEnd > cut) editor.deleteText(cut, lineEnd - cut, "user");
  });
}
