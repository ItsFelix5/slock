import { resolveEmojiGlyph } from "@slock/blockkit";
import { service } from "@slock/core/solid";
import type { TextEditor } from "@slock/ui/editor/prose";
import { matchTypedEmojiShortcode } from "./matchTypedEmojiShortcode";

const emoji = service("emoji");

export function resolvedEmojiName(name: string): boolean {
  return typeof emoji.source.url(name) === "string" || !!resolveEmojiGlyph(name, emoji.source);
}

export function emojiAutoconvert(editor: TextEditor): () => void {
  return editor.onChange((source) => {
    if (source !== "user") return;
    const selection = editor.getSelection();
    if (selection?.length !== 0) return;
    const match = matchTypedEmojiShortcode(editor.textBefore(selection.index));
    if (!match) return;
    if (!resolvedEmojiName(match.name)) return void emoji.source.load();
    editor.replaceOps(
      match.start,
      match.end - match.start,
      [{ insert: { emoji: { name: match.name } } }],
      "api",
    );
  });
}
