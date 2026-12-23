import Block from "quill/blots/block";
import { bindLinePrefix } from "./blockShortcuts";
import Quill from "./quill";

const CONTAINER_PREFIX = /^==$/;

export default class ContainerBlot extends Block {
  static override blotName = "container";
  static override tagName = "summary";

  static bindShortcut(editor: Quill) {
    bindLinePrefix(editor, {
      prefix: CONTAINER_PREFIX,
      length: 2,
      format: ContainerBlot.blotName,
      value: true,
    });
  }
}

Quill.register(ContainerBlot);
