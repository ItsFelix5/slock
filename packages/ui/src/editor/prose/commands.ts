import {
  EXIT_ON_BACKSPACE_FORMATS,
  INLINE_MARKS,
  INLINE_STYLE_FORMATS,
  SINGLE_LINE_FORMATS,
} from "../formats";
import type { Attributes, Op } from "./opList";
import { deleteRange, formatLines, insertAt, lineFormatAttributes, withAttribute } from "./opsEdit";
import type { ProseEditor } from "./ProseEditor";

export const MAX_INDENT = 8;
const CODE_TAB = "  ";
const EXITABLE_BLOCK_FORMATS = ["blockquote", "list"];

export interface CommandOptions {
  extended: boolean;
  custom: string[];
}

const user = "user";

function clearFormats(names: string[], custom: string[]) {
  return (attributes: Attributes | undefined) =>
    names.reduce<Attributes>(
      (next, name) => lineFormatAttributes(next, name, false, custom),
      attributes ?? {},
    );
}

function collapsedCaret(editor: ProseEditor) {
  const { index, length } = editor.selectionRange();
  const line = length === 0 ? editor.getLine(index) : undefined;
  return line && { index, line };
}

function codeExit(editor: ProseEditor, custom: string[]): boolean {
  const caret = collapsedCaret(editor);
  if (!caret?.line.attributes["code-block"] || caret.line.length !== 1) return false;
  const previous = editor.getLine(caret.index - 1);
  if (!(previous?.attributes["code-block"] && previous.length === 1)) return false;
  editor.edit(
    (ops) =>
      formatLines(
        deleteRange(ops, caret.index, 1),
        caret.index - 1,
        1,
        clearFormats(["code-block"], custom),
      ),
    user,
    { index: caret.index - 1, length: 0 },
  );
  return true;
}

export function newline(editor: ProseEditor, { extended, custom }: CommandOptions): boolean {
  if (codeExit(editor, custom)) return true;
  const { index, length } = editor.selectionRange();
  const line = editor.getLine(index);
  if (!line) return false;
  if (extended && length === 0 && editor.getText(line.index, line.offset) === "```") {
    editor.edit(
      (ops) =>
        formatLines(deleteRange(ops, line.index, 3), line.index, 1, (attrs) =>
          lineFormatAttributes(attrs, "code-block", true, custom),
        ),
      user,
      { index: line.index, length: 0 },
    );
    return true;
  }
  const format = editor.getFormat(index, length);
  const exitable = EXITABLE_BLOCK_FORMATS.filter((name) => format[name]);
  if (line.length === 1 && exitable.length) {
    editor.edit(
      (ops) => formatLines(ops, index, 1, clearFormats([...exitable, "indent"], custom)),
      user,
    );
    return true;
  }
  const singleLine = [...SINGLE_LINE_FORMATS, ...custom];
  const next = (attrs: Attributes | undefined) => {
    const cleared = clearFormats(singleLine, custom)(attrs);
    return attrs?.list === "checked" ? { ...cleared, list: "unchecked" } : cleared;
  };
  editor.edit(
    (ops) =>
      formatLines(
        insertAt(deleteRange(ops, index, length), index, [
          { attributes: line.attributes, insert: "\n" },
        ]),
        index + 1,
        1,
        next,
      ),
    user,
    { index: index + 1, length: 0 },
  );
  return true;
}

export function backspaceInline(editor: ProseEditor): boolean {
  const caret = collapsedCaret(editor);
  if (!caret) return false;
  const format = editor.getFormat();
  const active = INLINE_STYLE_FORMATS.find(
    (name) => format[name] && !(caret.index > 0 && editor.getFormat(caret.index - 1, 1)[name]),
  );
  if (!active) return false;
  editor.format(active, false, user);
  return true;
}

export function outdentBackspace(editor: ProseEditor): boolean {
  const caret = collapsedCaret(editor);
  if (caret?.line.offset !== 0) return false;
  const { attributes } = caret.line;
  if (attributes.indent) shiftIndent(editor, -1);
  else if (attributes.list) editor.formatLine(caret.index, 0, "list", false, user);
  else return false;
  return true;
}

export function exitBlockBackspace(editor: ProseEditor, options: CommandOptions): boolean {
  const caret = collapsedCaret(editor);
  if (caret?.line.offset !== 0 || !options.extended) return false;
  const exit = [...EXIT_ON_BACKSPACE_FORMATS, ...options.custom].find(
    (name) => caret.line.attributes[name],
  );
  if (!exit) return false;
  editor.formatLine(caret.index, 0, exit, false, user);
  return true;
}

export function backspaceBlockEmbed(editor: ProseEditor): boolean {
  const caret = collapsedCaret(editor);
  if (caret?.line.offset !== 0 || caret.index === 0) return false;
  const previous = editor.getLine(caret.index - 1);
  if (!previous?.embed) return false;
  editor.deleteText(previous.index, 1, user);
  return true;
}

export function shiftIndent(editor: ProseEditor, step: 1 | -1) {
  const { index, length } = editor.selectionRange();
  editor.edit(
    (ops) =>
      formatLines(ops, index, length, (attrs) => {
        const indent = Math.min(Math.max(Number(attrs?.indent ?? 0) + step, 0), MAX_INDENT);
        return withAttribute(attrs, "indent", indent);
      }),
    user,
    { index, length },
  );
}

function codeTab(editor: ProseEditor, shift: boolean): boolean {
  const { index, length } = editor.selectionRange();
  if (length === 0 && !shift) {
    editor.insertText(index, CODE_TAB, undefined, user);
    editor.setSelection(index + CODE_TAB.length, 0, "silent");
    return true;
  }
  const starts = editor
    .getLines()
    .filter(
      (line) =>
        line.index <= Math.max(index, index + length - 1) && line.index + line.length > index,
    )
    .map((line) => line.index)
    .reverse();
  let removedFirst = 0;
  editor.edit(
    (ops) =>
      starts.reduce<Op[]>((next, start, position) => {
        if (!shift) return insertAt(next, start, [{ insert: CODE_TAB }]);
        if (editor.getText(start, CODE_TAB.length) !== CODE_TAB) return next;
        if (position === starts.length - 1) removedFirst = CODE_TAB.length;
        return deleteRange(next, start, CODE_TAB.length);
      }, ops),
    user,
    {
      index: shift ? Math.max(index - removedFirst, 0) : index + CODE_TAB.length,
      length: length + (starts.length - 1) * (shift ? -CODE_TAB.length : CODE_TAB.length),
    },
  );
  return true;
}

export function tab(editor: ProseEditor, shift: boolean): boolean {
  const { index, length } = editor.selectionRange();
  const line = editor.getLine(index);
  if (line?.attributes["code-block"]) return codeTab(editor, shift);
  if (line?.attributes.list && editor.built.formats.has("indent")) {
    if (shift && !line.attributes.indent) return false;
    if (!shift && Number(line.attributes.indent ?? 0) >= MAX_INDENT) return true;
    shiftIndent(editor, shift ? -1 : 1);
    return true;
  }
  if (shift) {
    if (length !== 0 || editor.getText(index - 1, 1) !== "\t") return false;
    editor.deleteText(index - 1, 1, user);
    return true;
  }
  editor.edit((ops) => insertAt(deleteRange(ops, index, length), index, [{ insert: "\t" }]), user, {
    index: index + 1,
    length: 0,
  });
  return true;
}

export function leaveEndBlock(editor: ProseEditor, options: CommandOptions): boolean {
  const caret = collapsedCaret(editor);
  if (!caret || caret.index !== editor.getLength() - 1) return false;
  const format = editor.getFormat(caret.index);
  const blocks = [...EXIT_ON_BACKSPACE_FORMATS, ...options.custom].filter((name) => format[name]);
  if (blocks.length > 0) {
    const attributes = Object.fromEntries(blocks.map((name) => [name, format[name]]));
    editor.edit(
      (ops) =>
        formatLines(
          insertAt(ops, caret.index, [{ attributes, insert: "\n" }]),
          caret.index + 1,
          1,
          clearFormats(blocks, options.custom),
        ),
      user,
      { index: caret.index + 1, length: 0 },
    );
    return true;
  }
  const marks = INLINE_MARKS.filter(([, name]) => format[name]);
  if (marks.length === 0) return false;
  for (const [, name] of marks) editor.format(name, false, user);
  return true;
}

export function exitTag(editor: ProseEditor, direction: "left" | "right"): boolean {
  const caret = collapsedCaret(editor);
  if (!(caret && editor.getFormat().tag)) return false;
  const tagAt = (index: number) => !!editor.getFormat(index, 1).tag;
  const { index } = caret;
  const atEdge =
    direction === "left"
      ? tagAt(index) && (index === 0 || !tagAt(index - 1))
      : index > 0 && tagAt(index - 1) && !tagAt(index);
  if (!atEdge) return false;
  editor.format("tag", false, user);
  return true;
}
