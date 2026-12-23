import { resolveEmojiGlyph } from "@slock/blockkit";
import { service } from "@slock/core/solid";
import type Quill from "@slock/ui/editor/quill";
import { textBefore } from "@slock/ui/editor/quillText";
import { matchTypedEmojiShortcode } from "./matchTypedEmojiShortcode";

const emoji = service("emoji");

export function resolvedEmojiName(name: string): boolean {
  return typeof emoji.source.url(name) === "string" || !!resolveEmojiGlyph(name, emoji.source);
}

export function emojiAutoconvert(quill: Quill): () => void {
  const convert = (_delta: unknown, _old: unknown, source: string) => {
    if (source !== "user") return;
    const selection = quill.getSelection();
    if (selection?.length !== 0) return;
    const match = matchTypedEmojiShortcode(textBefore(quill, selection.index));
    if (!match) return;
    if (!resolvedEmojiName(match.name)) return void emoji.source.load();
    quill.deleteText(match.start, match.end - match.start, "api");
    quill.insertEmbed(match.start, "emoji", { name: match.name }, "api");
    quill.setSelection(match.start + 1, 0, "api");
  };
  quill.on("text-change", convert);
  return () => quill.off("text-change", convert);
}
