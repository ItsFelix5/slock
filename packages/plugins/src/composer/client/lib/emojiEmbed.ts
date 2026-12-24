import { resolveEmojiGlyph } from "@slock/blockkit";
import { service } from "@slock/core/solid";
import { registerEmbed } from "@slock/ui/editor/prose";
import { emojiValue } from "./embedValues";

const emoji = service("emoji");

function paint(node: HTMLElement, face: HTMLElement, name: string) {
  const url = emoji.source.url(name);
  const glyph = url ? undefined : resolveEmojiGlyph(name, emoji.source);
  const text = glyph ?? `:${name}:`;
  node.dataset.copy = text;
  node.classList.toggle("emoji", !!glyph);
  if (url) {
    const img = document.createElement("img");
    img.className = "emoji-img";
    img.src = url;
    img.alt = text;
    face.replaceChildren(img);
  } else face.textContent = text;
  return url !== undefined || glyph !== undefined;
}

function parseEmoji(value: unknown): { name: string } | undefined {
  const name = emojiValue(value);
  return name === undefined ? undefined : { name };
}

registerEmbed("emoji", parseEmoji, ({ name }) => {
  const node = document.createElement("span");
  node.className = "bk-composer-emoji";
  node.dataset.name = name;
  node.title = `:${name}:`;
  const face = document.createElement("span");
  node.append(face);
  if (!paint(node, face, name)) void emoji.source.load().then(() => paint(node, face, name));
  return node;
});
