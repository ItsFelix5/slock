import Blockquote from "quill/formats/blockquote";
import QuotableListItem from "./QuotableListItem";

export default class QuotableBlockquote extends Blockquote {
  override replaceWith(
    ...args: Parameters<Blockquote["replaceWith"]>
  ): ReturnType<Blockquote["replaceWith"]> {
    const next = super.replaceWith(...args);
    if (next instanceof QuotableListItem) next.quote(true);
    return next;
  }
}
