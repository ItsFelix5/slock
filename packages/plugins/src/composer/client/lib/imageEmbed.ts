import { registerEmbed } from "@slock/ui/editor/prose";
import { imageValue } from "./embedValues";

registerEmbed("inlineImage", imageValue, (value) => {
  const node = document.createElement("figure");
  node.className = "composer-inline-image";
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
});
