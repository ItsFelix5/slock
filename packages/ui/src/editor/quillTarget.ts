import type { EditorTarget, LinkSpan } from "./editorTarget";
import { SINGLE_LINE_FORMATS } from "./formats";
import { linkifyBeforeSubmit } from "./linkAutolink";
import Quill, { Delta } from "./quill";

const CONTINUED_BLOCK_FORMATS = ["blockquote", "list", "code-block"];
const EXITABLE_BLOCK_FORMATS = ["blockquote", "list"];

function insertNewline(quill: Quill, extended: boolean, lineFormats: string[]) {
  const singleLine = [...SINGLE_LINE_FORMATS, ...lineFormats];
  const range = quill.getSelection();
  if (!range) return;
  const [line, offset] = quill.getLine(range.index);
  if (extended && range.length === 0 && quill.getText(range.index - offset, offset) === "```") {
    const at = range.index - 3;
    quill.deleteText(at, 3);
    quill.formatLine(at, 1, "code-block", true, "user");
    quill.setSelection(at, 0, "silent");
    return;
  }
  const exitable = EXITABLE_BLOCK_FORMATS.filter((name) => quill.getFormat(range)[name]);
  if (line && line.length() === 1 && exitable.length) {
    for (const name of [...exitable, "indent"])
      quill.formatLine(range.index, 1, name, false, "user");
    return;
  }
  const format = Object.fromEntries(
    Object.entries(quill.getFormat(range)).filter(([name]) =>
      [...CONTINUED_BLOCK_FORMATS, ...singleLine].includes(name),
    ),
  );
  quill.deleteText(range.index, range.length, "user");
  quill.insertText(range.index, "\n", format, "user");
  for (const name of singleLine) {
    if (name in format) quill.formatLine(range.index + 1, 1, name, false, "user");
  }
  quill.setSelection(range.index + 1, 0, "silent");
}

function linkAt(quill: Quill, node: HTMLElement): LinkSpan | undefined {
  if (!node.isConnected) return;
  const blot = Quill.find(node, true);
  if (!(blot && "length" in blot)) return;
  const index = quill.getIndex(blot);
  const length = blot.length();
  const format = quill.getFormat(index, length);
  return typeof format.link === "string"
    ? { button: !!format.link_button, index, length, url: format.link }
    : undefined;
}

export function quillTarget(
  quill: Quill,
  options: { extended: boolean; lineFormats: () => string[] },
): EditorTarget {
  return {
    container: quill.container,
    formatLine: (range, name, value, source) =>
      quill.formatLine(range.index, range.length, name, value, source),
    formatText: (range, attributes, source) =>
      quill.formatText(range.index, range.length, attributes, source),
    getBounds: (range) => quill.getBounds(range.index, range.length),
    getFormat: (range) => (range ? quill.getFormat(range) : quill.getFormat()),
    getSelection: () => quill.getSelection(),
    getText: (range) => quill.getText(range.index, range.length),
    isEnabled: () => quill.isEnabled(),
    linkAt: (node) => linkAt(quill, node),
    linkifyBeforeSubmit: () => linkifyBeforeSubmit(quill),
    newline: () => insertNewline(quill, options.extended, options.lineFormats()),
    replaceText: (range, text, attributes, source) =>
      quill.updateContents(
        new Delta().retain(range.index).delete(range.length).insert(text, attributes),
        source,
      ),
    root: quill.root,
    rootSelector: ".ql-editor",
    setSelection: (range, source) => quill.setSelection(range.index, range.length, source),
    subscribe: (listener) => {
      quill.on("editor-change", listener);
      return () => quill.off("editor-change", listener);
    },
    toggleInline: (name) => {
      quill.format(name, !quill.getFormat()[name], "user");
      quill.root.classList.toggle("ql-blank", quill.editor.isBlank());
    },
  };
}
