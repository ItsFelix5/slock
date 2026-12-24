import { Plugin } from "prosemirror-state";
import { DELTA_CLIPBOARD_TYPE } from "../clipboardTypes";
import type { EditorRange as Range } from "../editorTarget";
import { isPlainPasteShortcut, markdownPasteOps } from "../markdownPaste";
import { linkifySelectionPaste } from "./autolink";
import { copyPayload } from "./htmlCopy";
import { htmlToOps } from "./htmlPaste";
import { type Attributes, type Op, sliceOps } from "./opList";
import { deleteRange, formatLines, insertAt, totalLength } from "./opsEdit";
import type { ProseEditor } from "./ProseEditor";

const LINE_SHAPES = ["blockquote", "code-block", "header", "indent", "list", "listOffset"];
const TAKEN_OVER = ["indent", "blockquote", "list"];

export interface PasteHandlers {
  keepPastedHeaders?: boolean;
  onPasteFiles?: (files: FileList) => void;
  onPasteText?: (editor: ProseEditor, event: ClipboardEvent) => boolean;
}

interface CopiedOps {
  openEnd: boolean;
  ops: Op[];
}

function copiedOps(editor: ProseEditor, { index, length }: Range): CopiedOps {
  const ops = editor.getOps(index, length);
  const texts = ops.map((op) => (typeof op.insert === "string" ? op.insert : ""));
  const partial = texts.some((text) => text.includes("\n")) && !texts.at(-1)?.endsWith("\n");
  const shape = Object.entries(editor.getLine(index + length)?.attributes ?? {}).filter(([name]) =>
    LINE_SHAPES.includes(name),
  );
  if (!(partial && shape.length)) return { openEnd: false, ops };
  return { openEnd: true, ops: [...ops, { attributes: Object.fromEntries(shape), insert: "\n" }] };
}

function endFormat(pasted: readonly Op[]): Attributes | undefined {
  const last = pasted.at(-1);
  return typeof last?.insert === "string" && last.insert.endsWith("\n")
    ? last.attributes
    : undefined;
}

function endsLine(editor: ProseEditor, { index, length }: Range): boolean {
  return editor.getText(index + length, 1) === "\n";
}

function withoutLastChar(ops: readonly Op[]): Op[] {
  return sliceOps(ops, 0, totalLength(ops) - 1);
}

function takeOver(attributes: Attributes | undefined, format: Attributes): Attributes {
  const kept = Object.fromEntries(
    Object.entries(attributes ?? {}).filter(([name]) => !TAKEN_OVER.includes(name)),
  );
  return { ...kept, ...format };
}

export function pasteOps(
  editor: ProseEditor,
  range: Range,
  pasted: readonly Op[],
  mayTakeOverLine = true,
) {
  const format = mayTakeOverLine ? endFormat(pasted) : undefined;
  const takesOverLine = !!format && endsLine(editor, range);
  const body = takesOverLine ? withoutLastChar(pasted) : pasted;
  const caret = range.index + totalLength(body);
  editor.edit(
    (ops) => {
      const next = insertAt(deleteRange(ops, range.index, range.length), range.index, body);
      return takesOverLine && format
        ? formatLines(next, caret, 1, (attributes) => takeOver(attributes, format))
        : next;
    },
    "user",
    { index: caret, length: 0 },
  );
}

function pastedOps(
  editor: ProseEditor,
  data: DataTransfer,
  index: number,
  handlers: PasteHandlers,
) {
  const text = data.getData("text/plain");
  const html = data.getData("text/html");
  const formats = editor.getFormat(index);
  if (formats["code-block"]) {
    return [{ attributes: { "code-block": formats["code-block"] }, insert: text }];
  }
  const converted = html ? htmlToOps(html, handlers.keepPastedHeaders ?? false) : [];
  if (converted.length) return converted;
  return text ? [{ attributes: formats, insert: text }] : [];
}

function pasteMarkdown(editor: ProseEditor, data: DataTransfer, handlers: PasteHandlers) {
  const text = data.getData("text/plain");
  const { formats } = editor.built;
  const ops = markdownPasteOps(text, data.getData("text/html"), {
    blocks: formats.has("list"),
    codeBlocks: formats.has("code-block"),
    headers: !!handlers.keepPastedHeaders && formats.has("header"),
  });
  if (!(text && ops)) return false;
  pasteOps(editor, editor.selectionRange(), ops);
  return true;
}

function paste(
  editor: ProseEditor,
  event: ClipboardEvent,
  handlers: PasteHandlers,
  plain: boolean,
) {
  const data = event.clipboardData;
  if (!(data && editor.isEnabled())) return false;
  event.preventDefault();
  if (data.files.length && handlers.onPasteFiles) {
    handlers.onPasteFiles(data.files);
    return true;
  }
  const json = data.getData(DELTA_CLIPBOARD_TYPE);
  if (handlers.onPasteText?.(editor, event)) return true;
  if (!(json || plain) && pasteMarkdown(editor, data, handlers)) return true;
  if (linkifySelectionPaste(editor, data.getData("text/plain"))) return true;
  const range = editor.selectionRange();
  if (!json) {
    pasteOps(editor, range, pastedOps(editor, data, range.index, handlers));
    return true;
  }
  const { openEnd, ops }: CopiedOps = JSON.parse(json);
  const splits = openEnd && !endsLine(editor, range);
  pasteOps(editor, range, splits ? withoutLastChar(ops) : ops, openEnd);
  return true;
}

function copy(editor: ProseEditor, event: ClipboardEvent, cut: boolean) {
  const range = editor.selectionRange();
  const data = event.clipboardData;
  if (!(data && range.length)) return false;
  event.preventDefault();
  const { html, text } = copyPayload(editor.getOps(range.index, range.length));
  data.setData("text/html", html);
  data.setData("text/plain", text);
  data.setData(DELTA_CLIPBOARD_TYPE, JSON.stringify(copiedOps(editor, range)));
  if (cut && editor.isEnabled()) editor.deleteText(range.index, range.length, "user");
  return true;
}

export function clipboardPlugin(editor: ProseEditor, handlers: PasteHandlers): Plugin {
  let plain = false;
  return new Plugin({
    props: {
      handleDOMEvents: {
        copy: (_view, event) => copy(editor, event, false),
        cut: (_view, event) => copy(editor, event, true),
        keydown: (_view, event) => {
          plain = isPlainPasteShortcut(event);
          return false;
        },
        keyup: () => {
          plain = false;
          return false;
        },
        paste: (_view, event) => paste(editor, event, handlers, plain),
      },
    },
  });
}
