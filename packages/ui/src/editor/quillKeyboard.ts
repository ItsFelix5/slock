import { INLINE_STYLE_FORMATS } from "./inlineFormats";
import { listAutofillBinding, listIndentBindings } from "./listOffset";
import type Quill from "./quill";
import { getEmbedBlot } from "./quill";

export const BASE_FORMATS = [...INLINE_STYLE_FORMATS, "tag", "link", "mention", "emoji"];
export const EXTENDED_FORMATS = [
  "blockquote",
  "container",
  "columnBreak",
  "context",
  "header",
  "indent",
  "list",
  "listOffset",
  "code-block",
  "divider",
  "date",
  "inlineImage",
];

export const SINGLE_LINE_FORMATS = ["container", "context", "header"];
export const EXIT_ON_BACKSPACE_FORMATS = [...SINGLE_LINE_FORMATS, "blockquote", "code-block"];

function tagExitBindings(getEditor: () => Quill) {
  const tagAt = (editor: Quill, index: number) => !!editor.getFormat(index, 1).tag;
  const exitWhen = (key: string, atEdge: (editor: Quill, index: number) => boolean) => ({
    key,
    collapsed: true,
    handler(range: { index: number }) {
      const editor = getEditor();
      if (!(editor.getFormat().tag && atEdge(editor, range.index))) return true;
      editor.format("tag", false, "user");
      return false;
    },
  });
  return {
    "tag exit left": exitWhen(
      "ArrowLeft",
      (editor, index) => tagAt(editor, index) && (index === 0 || !tagAt(editor, index - 1)),
    ),
    "tag exit right": exitWhen(
      "ArrowRight",
      (editor, index) => index > 0 && tagAt(editor, index - 1) && !tagAt(editor, index),
    ),
  };
}

export function quillKeyboardBindings(
  getEditor: () => Quill,
  formats: string[],
  checklists: boolean,
  lineFormats: string[] = [],
) {
  const has = (name: string) => formats.includes(name);
  const blockFormats = formats.some((name) => EXTENDED_FORMATS.includes(name));
  return {
    bold: false,
    italic: false,
    // Quill only binds Ctrl+Y on Windows.
    "redo ctrl y": {
      key: "y",
      ctrlKey: true,
      handler() {
        getEditor().history.redo();
        return false;
      },
    },
    // Quill deep merges same-named bindings, so its `blockquote: false` would stick.
    "list autofill": false,
    "quotable list autofill": has("list") && listAutofillBinding(checklists, has("listOffset")),
    ...(has("list") && has("indent") ? listIndentBindings() : {}),
    "embed backspace": {
      key: "Backspace",
      collapsed: true,
      handler(range: { index: number }) {
        const editor = getEditor();
        if (range.index === 0) return true;
        const [leaf, offset] = editor.getLeaf(range.index);
        if (!(leaf instanceof getEmbedBlot()) || offset === 0) return true;
        const text = leaf.contentNode.textContent;
        if (!text) return true;
        const at = leaf.offset(editor.scroll);
        editor.deleteText(at, 1, "user");
        editor.insertText(at, text, "user");
        editor.setSelection(at + text.length, 0, "silent");
        return false;
      },
    },
    ...(has("tag") ? tagExitBindings(getEditor) : {}),
    ...Object.fromEntries(
      INLINE_STYLE_FORMATS.map((format) => [
        `${format} backspace`,
        {
          key: "Backspace",
          collapsed: true,
          format: [format],
          handler(range: { index: number }) {
            const editor = getEditor();
            if (range.index > 0 && editor.getFormat(range.index - 1, 1)[format]) return true;
            editor.format(format, false, "user");
            return false;
          },
        },
      ]),
    ),
    ...(blockFormats
      ? {
          "header enter": false,
          ...Object.fromEntries(
            [...EXIT_ON_BACKSPACE_FORMATS, ...lineFormats].filter(has).map((format) => [
              `${format} backspace`,
              {
                key: "Backspace",
                collapsed: true,
                offset: 0,
                format: [format],
                handler() {
                  getEditor().format(format, false, "user");
                  return false;
                },
              },
            ]),
          ),
        }
      : {}),
  };
}
