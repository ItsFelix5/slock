import { BlockEmbed } from "quill/blots/block";
import EmbedBlot from "quill/blots/embed";
import Quill, { type Delta, type Range } from "quill/core";
import Bold from "quill/formats/bold";
import CodeBlock, { Code } from "quill/formats/code";
import Header from "quill/formats/header";
import Indent from "quill/formats/indent";
import Italic from "quill/formats/italic";
import Link from "quill/formats/link";
import Strike from "quill/formats/strike";
import Underline from "quill/formats/underline";
import ClientHighlightBlot from "./ClientHighlightBlot";
import DeltaClipboard, { type PasteFilter } from "./deltaClipboard";
import LinkButtonBlot from "./LinkButtonBlot";
import { embedSpec } from "./prose/embeds";
import QuotableBlockquote from "./QuotableBlockquote";
import QuotableListItem from "./QuotableListItem";
import TagBlot from "./TagBlot";

Quill.register("modules/clipboard", DeltaClipboard, true);
Quill.register({
  "formats/blockquote": QuotableBlockquote,
  "formats/bold": Bold,
  "formats/client_highlight": ClientHighlightBlot,
  "formats/code": Code,
  "formats/code-block": CodeBlock,
  "formats/header": Header,
  "formats/indent": Indent,
  "formats/italic": Italic,
  "formats/link": Link,
  "formats/link_button": LinkButtonBlot,
  "formats/list": QuotableListItem,
  "formats/strike": Strike,
  "formats/tag": TagBlot,
  "formats/underline": Underline,
});

export { Delta, default, type Op, Parchment, type Range } from "quill/core";
export { DELTA_CLIPBOARD_TYPE } from "./clipboardTypes";

export function filterPastes(quill: Quill, filter: PasteFilter) {
  if (quill.clipboard instanceof DeltaClipboard) quill.clipboard.filter = filter;
}

export function pasteDelta(quill: Quill, range: Range, pasted: Delta) {
  if (quill.clipboard instanceof DeltaClipboard) quill.clipboard.insert(range, pasted);
}

// Clicks can drop the caret inside an embed, where typing does nothing, or in a guard
// character, where Quill restores it in front of the typed text.
document.addEventListener("selectionchange", () => {
  const selection = document.getSelection();
  const anchor = selection?.anchorNode;
  if (!(selection?.isCollapsed && anchor)) return;
  const blot = Quill.find(anchor, true);
  if (!(blot instanceof EmbedBlot)) return;
  const container = blot.scroll.domNode.parentElement;
  const quill = container && Quill.find(container);
  if (!(quill instanceof Quill && quill.isEnabled()) || quill.composition.isComposing) return;
  const before =
    anchor === blot.leftGuard || (anchor !== blot.rightGuard && selection.anchorOffset === 0);
  quill.setSelection(quill.getIndex(blot) + (before ? 0 : 1), 0, "silent");
});

export function getEmbedBlot(): typeof EmbedBlot {
  return EmbedBlot;
}

export function registerQuillEmbed(kind: string, className: string) {
  Quill.register(
    class SharedEmbed extends EmbedBlot {
      static override blotName = kind;
      static override className = className;
      static override tagName = "span";

      static override create(value: unknown) {
        return embedSpec(kind).render(value);
      }

      static override value(node: HTMLElement) {
        return embedSpec(kind).read(node);
      }
    },
  );
}

export function getBlockEmbedBlot(): typeof BlockEmbed {
  return BlockEmbed;
}
