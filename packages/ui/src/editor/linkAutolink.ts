import { BARE_URL_RE, BOUNDARY_RE, urlBefore } from "./linkUrls";
import type Quill from "./quill";
import { textBefore } from "./quillText";

function insertedLength(delta: { ops?: { insert?: unknown }[] }): number {
  let length = 0;
  for (const op of delta.ops ?? []) {
    if (typeof op.insert === "string") length += op.insert.length;
    else if (op.insert !== undefined) length += 1;
  }
  return length;
}

function insertEndIndex(delta: { ops?: { retain?: unknown; insert?: unknown }[] }): number {
  let index = 0;
  for (const op of delta.ops ?? []) {
    if (typeof op.retain === "number") index += op.retain;
    else if (typeof op.insert === "string") index += op.insert.length;
    else if (op.insert !== undefined) index += 1;
  }
  return index;
}

function linkifyUrlEndingAt(quill: Quill, end: number): void {
  const found = urlBefore(textBefore(quill, end), end);
  if (!found) return;
  const format = quill.getFormat(found.start, found.end - found.start);
  if (format.link || format.code || format["code-block"]) return;
  quill.formatText(found.start, found.end - found.start, "link", found.url, "api");
}

export function wireLinkAutoconvert(quill: Quill): void {
  quill.on("text-change", (delta, _old, source) => {
    if (source !== "user") return;
    const cursor = insertEndIndex(delta);
    if (insertedLength(delta) <= 1) {
      const justTyped = textBefore(quill, cursor).at(-1);
      if (!(justTyped && BOUNDARY_RE.test(justTyped))) return;
      linkifyUrlEndingAt(quill, cursor);
      return;
    }
    linkifyUrlEndingAt(quill, cursor);
  });
}

export function linkifySelectionPaste(quill: Quill, url: string): boolean {
  const trimmed = url.trim();
  if (!BARE_URL_RE.test(trimmed)) return false;
  const selection = quill.getSelection();
  if (!selection || selection.length === 0) return false;
  quill.formatText(selection.index, selection.length, "link", trimmed, "user");
  quill.setSelection(selection.index + selection.length, 0, "silent");
  return true;
}

export function linkifyBeforeSubmit(quill: Quill): void {
  linkifyUrlEndingAt(quill, quill.getSelection()?.index ?? quill.getLength());
}
