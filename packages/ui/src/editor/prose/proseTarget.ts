import type { Mark, Node } from "prosemirror-model";
import type { EditorTarget, LinkSpan } from "../editorTarget";
import { linkifyBeforeSubmit } from "./autolink";
import { newline } from "./commands";
import { deleteRange, insertAt } from "./opsEdit";
import type { ProseEditor } from "./ProseEditor";
import { posToIndex } from "./positions";

function linkSpan(doc: Node, pos: number): LinkSpan | undefined {
  const $pos = doc.resolve(pos);
  const { parent } = $pos;
  const type = doc.type.schema.marks.link;
  if (!(type && parent.type.name === "line")) return;
  let found: { end: number; mark: Mark; start: number } | undefined;
  parent.forEach((child, offset) => {
    const mark = child.marks.find((candidate) => candidate.type === type);
    const start = $pos.start() + offset;
    const end = start + child.nodeSize;
    if (!mark) return;
    if (found && found.end === start && found.mark.eq(mark)) found.end = end;
    else if (!found || found.end < pos) found = { end, mark, start };
  });
  if (!(found && found.start <= pos && pos <= found.end)) return;
  const index = posToIndex(doc, found.start);
  return {
    button: !!found.mark.attrs.link_button,
    index,
    length: posToIndex(doc, found.end) - index,
    url: String(found.mark.attrs.href),
  };
}

export function proseTarget(editor: ProseEditor, options: { extended: boolean }): EditorTarget {
  return {
    container: editor.container,
    formatLine: (range, name, value, source) =>
      editor.formatLine(range.index, range.length, name, value, source),
    formatText: (range, attributes, source) =>
      editor.formatText(range.index, range.length, attributes, source),
    getBounds: (range) => editor.getBounds(range.index, range.length),
    getFormat: (range) =>
      range ? editor.getFormat(range.index, range.length) : editor.getFormat(),
    getSelection: () => editor.getSelection(),
    getText: (range) => editor.getText(range.index, range.length),
    isEnabled: () => editor.isEnabled(),
    linkAt: (node) => {
      if (!node.isConnected) return;
      const pos = editor.view.posAtDOM(node, 0);
      return linkSpan(editor.view.state.doc, pos);
    },
    linkifyBeforeSubmit: () => linkifyBeforeSubmit(editor),
    newline: () => {
      newline(editor, { custom: editor.built.custom, extended: options.extended });
    },
    replaceText: (range, text, attributes, source) =>
      editor.edit(
        (ops) =>
          insertAt(deleteRange(ops, range.index, range.length), range.index, [
            { attributes, insert: text },
          ]),
        source,
        { index: range.index + text.length, length: 0 },
      ),
    root: editor.root,
    rootSelector: ".rich-editor",
    setSelection: (range, source) => editor.setSelection(range.index, range.length, source),
    subscribe: (listener) => {
      const offChange = editor.onChange(listener);
      const offSelection = editor.onSelection(listener);
      return () => {
        offChange();
        offSelection();
      };
    },
    toggleInline: (name) => editor.format(name, !editor.getFormat()[name], "user"),
  };
}
