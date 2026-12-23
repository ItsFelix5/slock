import type { ShortcutSpec } from "@slock/ui";

export const PICKER_SHORTCUTS = {
  keepOpen: {
    combo: { key: "Enter", shift: true },
    group: "Lists",
    id: "emojiPicker.keepOpen",
    label: "Emoji picker: react and keep open",
    scope: "lists",
  },
} as const satisfies Record<string, ShortcutSpec>;
