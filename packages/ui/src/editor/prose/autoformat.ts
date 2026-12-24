import { escapeRegExp } from "@slock/core";
import { Plugin } from "prosemirror-state";
import { WHITESPACE_RE } from "../../textHighlight";
import { INLINE_MARKS, type LinePrefixFormat } from "../formats";
import { deleteRange, formatInline, formatLineWith, insertAt } from "./opsEdit";
import type { ProseEditor } from "./ProseEditor";
import { posToIndex } from "./positions";

const LIST_PREFIX = /^\s*?(\d+\.|-|\*)$/;
const CHECKLIST_PREFIX = /^\s*?(\d+\.|-|\*|\[ ?\]|\[x\])$/;

const LINE_PREFIXES: LinePrefixFormat[] = [
  { format: "blockquote", length: 1, prefix: /^>$/, value: true },
  { format: "header", length: 1, prefix: /^#$/, value: 1 },
  { format: "header", length: 2, prefix: /^##$/, value: 2 },
  { format: "header", length: 3, prefix: /^###$/, value: 3 },
  { format: "header", length: 4, prefix: /^####$/, value: 4 },
  { format: "container", length: 2, prefix: /^==$/, value: true },
  { format: "context", length: 2, prefix: /^-#$/, value: true },
];

const EMBED_SHORTCUTS = [
  { char: "-", kind: "divider", prefix: /^--$/ },
  { char: "|", kind: "columnBreak", prefix: /^\|\|$/ },
];

const MARK_PATTERNS = INLINE_MARKS.map(([char, format]) => ({
  char,
  format,
  pattern: new RegExp(`${escapeRegExp(char)}([^${escapeRegExp(char)}\\n]+)$`),
}));

export interface AutoformatOptions {
  checklists: boolean;
  custom: string[];
  linePrefixes: LinePrefixFormat[];
}

function listValue(marker: string) {
  if (marker === "[x]") return "checked";
  if (marker.startsWith("[")) return "unchecked";
  return marker.endsWith(".") ? "ordered" : "bullet";
}

export function typedTextHandler(editor: ProseEditor, options: AutoformatOptions) {
  const has = (name: string) => editor.built.formats.has(name);
  const user = "user";

  const caret = () => {
    const { index } = editor.selectionRange();
    const line = editor.getLine(index);
    return line && { index, line, before: editor.alignedText(line.index, line.offset) };
  };

  const listAutofill = () => {
    const where = caret();
    if (!(where && has("list")) || where.line.attributes["code-block"]) return false;
    const match = (options.checklists ? CHECKLIST_PREFIX : LIST_PREFIX).exec(where.before);
    if (!match) return false;
    const marker = where.before.trim();
    const start = Number.parseInt(marker, 10);
    if (start > 1 && !has("listOffset")) return false;
    const lineStart = where.line.index;
    editor.edit(
      (ops) => {
        const listed = formatLineWith(
          deleteRange(ops, lineStart, where.before.length),
          lineStart,
          1,
          "list",
          listValue(marker),
          editor.built.custom,
        );
        return marker.endsWith(".") && start > 1
          ? formatLineWith(listed, lineStart, 1, "listOffset", start - 1, editor.built.custom)
          : listed;
      },
      user,
      { index: lineStart, length: 0 },
    );
    return true;
  };

  const linePrefix = () => {
    const where = caret();
    const found =
      where &&
      [...LINE_PREFIXES, ...options.linePrefixes].find(
        (entry) => has(entry.format) && entry.prefix.test(where.before),
      );
    if (!(where && found)) return false;
    const lineStart = where.line.index;
    editor.edit(
      (ops) =>
        formatLineWith(
          deleteRange(ops, lineStart, found.length),
          lineStart,
          1,
          found.format,
          found.value,
          editor.built.custom,
        ),
      user,
      { index: lineStart, length: 0 },
    );
    return true;
  };

  const embedShortcut = (char: string) => {
    const where = caret();
    const found = EMBED_SHORTCUTS.find(
      (entry) => entry.char === char && has(entry.kind) && where && entry.prefix.test(where.before),
    );
    if (!(where && found)) return false;
    const at = where.index - 2;
    editor.edit(
      (ops) => insertAt(deleteRange(ops, at, 2), at, [{ insert: { [found.kind]: true } }]),
      user,
      { index: at + 1, length: 0 },
    );
    return true;
  };

  const typedMark = (char: string) => {
    const mark = MARK_PATTERNS.find((entry) => entry.char === char);
    const where = caret();
    if (!(mark && where)) return false;
    const format = editor.getFormat(where.index);
    if (format.code || format["code-block"]) return false;
    const lineStart = where.line.index;
    if (has("code-block") && char === "`" && where.before === "``") {
      editor.edit(
        (ops) =>
          formatLineWith(
            deleteRange(ops, lineStart, 2),
            lineStart,
            1,
            "code-block",
            true,
            editor.built.custom,
          ),
        user,
        { index: lineStart, length: 0 },
      );
      return true;
    }
    const match = mark.pattern.exec(where.before);
    if (!match) return false;
    const start = where.index - match[0].length;
    const preceding = where.before[start - lineStart - 1];
    if (preceding !== undefined && !WHITESPACE_RE.test(preceding)) return false;
    const inner = match[1]?.length ?? 0;
    editor.edit(
      (ops) => deleteRange(formatInline(ops, start + 1, inner, mark.format, true), start, 1),
      user,
      { index: start + inner, length: 0 },
    );
    editor.format(mark.format, false, user);
    return true;
  };

  return (from: number, to: number, text: string) => {
    if (from !== to || text.length !== 1) return false;
    if (text === " ") return listAutofill() || linePrefix();
    return embedShortcut(text) || typedMark(text);
  };
}

export function autoformatPlugin(editor: ProseEditor, options: AutoformatOptions): Plugin {
  const handle = typedTextHandler(editor, options);
  return new Plugin({
    props: {
      handleTextInput: (view, from, to, text) =>
        !view.composing &&
        handle(posToIndex(view.state.doc, from), posToIndex(view.state.doc, to), text),
    },
  });
}
