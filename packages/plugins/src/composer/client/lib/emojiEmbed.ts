import { resolveEmojiGlyph } from "@slock/blockkit";
import { service } from "@slock/core/solid";
import Quill, { getEmbedBlot } from "@slock/ui/editor/quill";
import { asElement } from "@slock/ui/editor/quillText";

const emoji = service("emoji");

interface EmojiValue {
  name: string;
}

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

class EmojiBlot extends getEmbedBlot() {
  static override blotName = "emoji";
  static override className = "bk-composer-emoji";
  static override tagName = "span";

  static override create(value: EmojiValue) {
    const node = asElement(super.create(value), "emoji");
    node.className = "bk-composer-emoji";
    node.dataset.name = value.name;
    node.title = `:${value.name}:`;
    const face = document.createElement("span");
    node.append(face);
    if (!paint(node, face, value.name))
      void emoji.source.load().then(() => paint(node, face, value.name));
    return node;
  }

  static override value(node: HTMLElement): EmojiValue | undefined {
    const { name } = node.dataset;
    return name ? { name } : undefined;
  }
}

Quill.register(EmojiBlot);
