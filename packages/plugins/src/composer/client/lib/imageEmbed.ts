import Quill, { getBlockEmbedBlot } from "@slock/ui/editor/quill";
import { asElement } from "@slock/ui/editor/quillText";
import { type ImageValue, imageValue } from "./embedValues";

class InlineImageBlot extends getBlockEmbedBlot() {
  static override blotName = "inlineImage";
  static override className = "composer-inline-image";
  static override tagName = "figure";

  static override create(value: ImageValue) {
    const node = asElement(super.create(value), "inlineImage");
    node.contentEditable = "false";
    node.dataset.name = value.name;
    node.dataset.src = value.src;
    if (value.id) node.dataset.id = value.id;
    if (value.key) node.dataset.key = value.key;
    const image = document.createElement("img");
    image.src = value.src;
    image.alt = value.name;
    image.draggable = false;
    node.replaceChildren(image);
    return node;
  }

  static override value(node: HTMLElement): ImageValue | undefined {
    return imageValue(node.dataset);
  }
}

Quill.register(InlineImageBlot);
