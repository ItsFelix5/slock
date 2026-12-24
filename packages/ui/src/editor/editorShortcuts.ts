import { useShortcut } from "../hooks/useShortcut";
import type { EditorTarget } from "./editorTarget";
import { toggleCodeBlock } from "./format/formatBubbleButtons";
import { caretLink, followLink, toggleLinkButton } from "./format/linkEdit";
import { toggleUnicodeFont, type UnicodeFontKey } from "./format/unicodeFonts";
import { type InlineFormat, toggledCheck } from "./formats";

export function useEditorShortcuts(
  getTarget: () => EditorTarget | undefined,
  options: {
    codeBlocks: () => boolean;
    linkButtons: () => boolean;
    onSubmit: () => (() => void) | undefined;
  },
) {
  // hasFocus() is also true for an outer editor while a nested one has the caret.
  const focused = () => {
    const target = getTarget();
    return !!target && target.root === document.activeElement;
  };
  const format = (name: InlineFormat) => () => getTarget()?.toggleInline(name);
  const unicodeFont = (font: UnicodeFontKey) => () => {
    const target = getTarget();
    const range = target?.getSelection();
    if (!(target && range) || range.length === 0) return;
    const styled = toggleUnicodeFont(target.getText(range), font);
    target.replaceText(range, styled, target.getFormat(range), "user");
    target.setSelection({ index: range.index, length: styled.length }, "silent");
  };
  const checkToggle = () => {
    const target = getTarget();
    const range = target?.getSelection();
    if (!(target && range)) return;
    const next = toggledCheck(target.getFormat(range).list);
    return (
      next && (() => target.formatLine({ index: range.index, length: 1 }, "list", next, "user"))
    );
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
      getTarget()?.linkifyBeforeSubmit();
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
    handler: () => getTarget()?.newline(),
    id: "composer.newline",
    group: "Message box",
    label: "Insert a new line",
  });
  useShortcut({
    ...shared,
    combo: { key: "Enter", mod: true },
    enabled: () => focused() && !!checkToggle(),
    handler: () => checkToggle()?.(),
    id: "composer.toggleCheck",
    group: "Formatting",
    label: "Toggle checklist item",
  });
  useShortcut({
    ...shared,
    combo: { alt: true, key: "Enter" },
    enabled: () => {
      const target = getTarget();
      return focused() && !!target && !!caretLink(target);
    },
    handler: () => {
      const target = getTarget();
      const link = target && caretLink(target);
      if (target && link) followLink(target, link);
    },
    id: "composer.openLink",
    group: "Formatting",
    label: "Open link",
  });
  useShortcut({
    ...shared,
    combo: { key: "l", mod: true, shift: true },
    enabled: () => {
      const target = getTarget();
      return focused() && options.linkButtons() && !!target && !!caretLink(target);
    },
    handler: () => {
      const target = getTarget();
      const link = target && caretLink(target);
      if (target && link) toggleLinkButton(target, link);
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
    combo: { alt: true, key: "c", mod: true, shift: true },
    enabled: () => focused() && options.codeBlocks(),
    handler: () => {
      const target = getTarget();
      if (target) toggleCodeBlock(target);
    },
    id: "composer.codeBlock",
    group: "Formatting",
    label: "Code block",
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
