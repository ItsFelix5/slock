import Inline from "quill/blots/inline";

export default class LinkButtonBlot extends Inline {
  static override blotName = "link_button";
  static override tagName = "span";
  static override className = "ql-link-button";
}
