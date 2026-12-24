import { linkifySelectionPaste } from "./linkAutolink";
import { isPlainPasteShortcut, markdownPasteOps } from "./markdownPaste";
import Quill, { DELTA_CLIPBOARD_TYPE, pasteDelta } from "./quill";

const Delta = Quill.import("delta");
type Delta = InstanceType<typeof Delta>;

export function stripPastedHeader(_node: Element, delta: Delta) {
  return new Delta(
    delta.ops.map((op) => {
      if (!op.attributes?.header) return op;
      const { header: _header, ...attributes } = op.attributes;
      return { ...op, attributes };
    }),
  );
}

function pasteMarkdown(editor: Quill, event: ClipboardEvent, keepHeaders: boolean): boolean {
  const data = event.clipboardData;
  const text = data?.getData("text/plain");
  if (!(data && text && editor.isEnabled()) || data.types.includes(DELTA_CLIPBOARD_TYPE))
    return false;
  const ops = markdownPasteOps(text, data.getData("text/html"), {
    blocks: !!editor.scroll.query("list"),
    codeBlocks: !!editor.scroll.query("code-block"),
    headers: keepHeaders && !!editor.scroll.query("header"),
  });
  if (!ops) return false;
  pasteDelta(editor, editor.getSelection(true), new Delta(ops));
  return true;
}

export function wirePasteCapture(
  container: HTMLElement,
  editor: Quill,
  handlers: {
    keepPastedHeaders?: boolean;
    onPasteFiles?: (files: FileList) => void;
    onPasteText?: (quill: Quill, event: ClipboardEvent) => boolean;
  },
): () => void {
  let plainPaste = false;
  const onKeyDown = (event: KeyboardEvent) => {
    plainPaste = isPlainPasteShortcut(event);
  };
  const onKeyUp = () => {
    plainPaste = false;
  };
  const onPaste = (event: ClipboardEvent) => {
    const files = event.clipboardData?.files;
    if (files?.length && handlers.onPasteFiles) handlers.onPasteFiles(files);
    else if (
      !(
        handlers.onPasteText?.(editor, event) ||
        (!plainPaste && pasteMarkdown(editor, event, handlers.keepPastedHeaders ?? false)) ||
        linkifySelectionPaste(editor, event.clipboardData?.getData("text/plain") ?? "")
      )
    )
      return;
    event.preventDefault();
    event.stopPropagation();
  };
  container.addEventListener("keydown", onKeyDown, true);
  container.addEventListener("keyup", onKeyUp, true);
  container.addEventListener("paste", onPaste, true);
  return () => {
    container.removeEventListener("keydown", onKeyDown, true);
    container.removeEventListener("keyup", onKeyUp, true);
    container.removeEventListener("paste", onPaste, true);
  };
}
