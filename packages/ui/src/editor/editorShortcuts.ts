import { useShortcut } from "../hooks/useShortcut";
import { caretLink, followLink, toggleLinkButton } from "./format/linkEdit";
import { toggleUnicodeFont, type UnicodeFontKey } from "./format/unicodeFonts";
import type { InlineFormat } from "./inlineFormats";
import { linkifyBeforeSubmit } from "./linkAutolink";
import type Quill from "./quill";
import { SINGLE_LINE_FORMATS } from "./quillKeyboard";

const CONTINUED_BLOCK_FORMATS = ["blockquote", "list", "code-block"];
const EXITABLE_BLOCK_FORMATS = ["blockquote", "list"];

export function toggleInlineFormat(quill: Quill, name: InlineFormat) {
  quill.format(name, !quill.getFormat()[name], "user");
  quill.root.classList.toggle("ql-blank", quill.editor.isBlank());
}

function insertNewline(quill: Quill, extendedFormats: boolean, lineFormats: string[]) {
  const singleLine = [...SINGLE_LINE_FORMATS, ...lineFormats];
  const range = quill.getSelection();
  if (!range) return;
  const [, offset] = quill.getLine(range.index);
  if (
    extendedFormats &&
    range.length === 0 &&
    quill.getText(range.index - offset, offset) === "```"
  ) {
    const at = range.index - 3;
    quill.deleteText(at, 3);
    quill.formatLine(at, 1, "code-block", true, "user");
    quill.setSelection(at, 0, "silent");
    return;
  }
  const [line] = quill.getLine(range.index);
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

export function useEditorShortcuts(
  getQuill: () => Quill | undefined,
  options: {
    extendedFormats: boolean;
    lineFormats: () => string[];
    linkButtons: () => boolean;
    onSubmit: () => (() => void) | undefined;
  },
) {
  // hasFocus() is also true for an outer editor while a nested one has the caret.
  const focused = () => getQuill()?.root === document.activeElement;
  const format = (name: InlineFormat) => () => {
    const quill = getQuill();
    if (quill) toggleInlineFormat(quill, name);
  };
  const unicodeFont = (font: UnicodeFontKey) => () => {
    const quill = getQuill();
    if (!quill) return;
    const range = quill.getSelection();
    if (!range || range.length === 0) return;
    const styled = toggleUnicodeFont(quill.getText(range.index, range.length), font);
    const formats = quill.getFormat(range);
    quill.deleteText(range.index, range.length, "user");
    quill.insertText(range.index, styled, formats, "user");
    quill.setSelection(range.index, styled.length, "silent");
  };
  const shared = {
    allowInInputs: true,
    manual: true,
    scope: "composer",
  } as const;

  useShortcut({
    ...shared,
    combo: { key: "Enter" },
    enabled: () => focused() && !!options.onSubmit(),
    handler: () => {
      const quill = getQuill();
      if (quill) linkifyBeforeSubmit(quill);
      options.onSubmit()?.();
    },
    id: "composer.send",
    group: "Message box",
    label: "Send message",
  });
  useShortcut({
    ...shared,
    combo: { key: "Enter", shift: true },
    enabled: focused,
    handler: () => {
      const quill = getQuill();
      if (quill) insertNewline(quill, options.extendedFormats, options.lineFormats());
    },
    id: "composer.newline",
    group: "Message box",
    label: "Insert a new line",
  });
  useShortcut({
    ...shared,
    combo: { alt: true, key: "Enter" },
    enabled: () => {
      const quill = getQuill();
      return focused() && !!quill && !!caretLink(quill);
    },
    handler: () => {
      const quill = getQuill();
      const link = quill && caretLink(quill);
      if (link) followLink(quill, link);
    },
    id: "composer.openLink",
    group: "Formatting",
    label: "Open link",
  });
  useShortcut({
    ...shared,
    combo: { key: "l", mod: true, shift: true },
    enabled: () => {
      const quill = getQuill();
      return focused() && options.linkButtons() && !!quill && !!caretLink(quill);
    },
    handler: () => {
      const quill = getQuill();
      const link = quill && caretLink(quill);
      if (link) toggleLinkButton(quill, link);
    },
    id: "composer.linkButton",
    group: "Formatting",
    label: "Link as button",
  });
  useShortcut({
    ...shared,
    combo: { key: "b", mod: true },
    enabled: focused,
    handler: format("bold"),
    id: "composer.bold",
    group: "Formatting",
    label: "Bold",
  });
  useShortcut({
    ...shared,
    combo: { key: "i", mod: true },
    enabled: focused,
    handler: format("italic"),
    id: "composer.italic",
    group: "Formatting",
    label: "Italic",
  });
  useShortcut({
    ...shared,
    combo: { key: "x", mod: true, shift: true },
    enabled: focused,
    handler: format("strike"),
    id: "composer.strike",
    group: "Formatting",
    label: "Strikethrough",
  });
  useShortcut({
    ...shared,
    combo: { key: "u", mod: true },
    enabled: focused,
    handler: format("underline"),
    id: "composer.underline",
    group: "Formatting",
    label: "Underline",
  });
  useShortcut({
    ...shared,
    combo: { key: "h", mod: true, shift: true },
    enabled: focused,
    handler: format("client_highlight"),
    id: "composer.highlight",
    group: "Formatting",
    label: "Highlight",
  });
  useShortcut({
    ...shared,
    combo: { key: "c", mod: true, shift: true },
    enabled: focused,
    handler: format("code"),
    id: "composer.code",
    group: "Formatting",
    label: "Inline code",
  });
  useShortcut({
    ...shared,
    combo: { key: "d", mod: true, shift: true },
    enabled: focused,
    handler: unicodeFont("doubleStruck"),
    id: "composer.doubleStruck",
    group: "Formatting",
    label: "Double-struck",
  });
  useShortcut({
    ...shared,
    combo: { key: "g", mod: true, shift: true },
    enabled: focused,
    handler: unicodeFont("gothic"),
    id: "composer.gothic",
    group: "Formatting",
    label: "Gothic",
  });
  useShortcut({
    ...shared,
    combo: { key: "s", mod: true, shift: true },
    enabled: focused,
    handler: unicodeFont("cursive"),
    id: "composer.cursive",
    group: "Formatting",
    label: "Cursive",
  });
}
