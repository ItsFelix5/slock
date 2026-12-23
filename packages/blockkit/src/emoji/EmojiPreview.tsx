import { createMemo, Show } from "solid-js";
import { resolveEmojiGlyph } from "./emoji";
import { useEmojiSource } from "./emojiSource";
import "./EmojiPreview.css";

export default function EmojiPreview(props: { caption?: string; name: string }) {
  const emoji = useEmojiSource();
  const glyph = createMemo(() => resolveEmojiGlyph(props.name, emoji));
  return (
    <div class="emoji-preview">
      <Show
        fallback={<span class="emoji-preview-glyph">{glyph()}</span>}
        when={emoji.url(props.name)}
      >
        {(src) => <img alt="" class="emoji-preview-img" src={src()} />}
      </Show>
      <span class="emoji-preview-caption">{props.caption ?? `:${props.name}:`}</span>
    </div>
  );
}
