import type { ShortcutInfo } from "../../hooks/shortcutRegistry";
import type { IconName } from "../../media/Icon";
import type { InlineFormat } from "../inlineFormats";
import type Quill from "../quill";

export type BubbleButton = { icon: IconName; format: string } & (
  | { kind: "inline"; format: InlineFormat }
  | { kind: "block"; format: "blockquote" | "list"; value: string | true; label: string }
  | { kind: "link"; format: "link" }
  | { kind: "tag"; format: "tag" }
);

export const BUBBLE_BUTTONS: BubbleButton[] = [
  { format: "bold", icon: "bold", kind: "inline" },
  { format: "italic", icon: "italic", kind: "inline" },
  { format: "strike", icon: "strikethrough", kind: "inline" },
  { format: "underline", icon: "underline", kind: "inline" },
  { format: "code", icon: "code", kind: "inline" },
  { format: "link", icon: "link", kind: "link" },
  { format: "tag", icon: "highlight", kind: "tag" },
  { format: "list", icon: "bulleted-list", kind: "block", label: "Bulleted list", value: "bullet" },
  {
    format: "list",
    icon: "numbered-list",
    kind: "block",
    label: "Numbered list",
    value: "ordered",
  },
  { format: "list", icon: "check-list", kind: "block", label: "Checklist", value: "unchecked" },
  { format: "blockquote", icon: "quote", kind: "block", label: "Quote", value: true },
];

export function buttonHint(button: BubbleButton, shortcuts: ShortcutInfo[]) {
  if (button.kind === "block") return button.label;
  const shortcut = shortcuts.find(({ id }) => id === `composer.${button.format}`);
  return shortcut?.combo ? `${shortcut.label} (${shortcut.keys})` : shortcut?.label;
}

export function isButtonActive(button: BubbleButton, format: Record<string, unknown>) {
  if (button.kind === "block") {
    const current = format[button.format];
    return button.value === "unchecked"
      ? current === "unchecked" || current === "checked"
      : current === button.value;
  }
  if (button.kind === "tag") return !!(format.tag || format.client_highlight);
  return !!format[button.format];
}

export function toggleBlockFormat(
  quill: Quill,
  button: Extract<BubbleButton, { kind: "block" }>,
  active: boolean,
) {
  const range = quill.getSelection();
  if (range) {
    quill.formatLine(
      range.index,
      range.length,
      button.format,
      active ? false : button.value,
      "user",
    );
  }
}
