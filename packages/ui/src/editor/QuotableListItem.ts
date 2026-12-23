import type Quill from "quill/core";
import type { Range } from "quill/core";
import Blockquote from "quill/formats/blockquote";
import ListItem from "quill/formats/list";

const QUOTED_CLASS = "ql-quoted";

export default class QuotableListItem extends ListItem {
  quote(quoted: boolean) {
    this.domNode.classList.toggle(QUOTED_CLASS, quoted);
  }

  override format(name: string, value: string) {
    if (name === Blockquote.blotName && this.scroll.query(name)) {
      this.quote(!!value);
    } else if (name === ListItem.blotName && !value && this.formats()[Blockquote.blotName]) {
      this.replaceWith(Blockquote.blotName);
    } else super.format(name, value);
  }

  override formats() {
    const quoted = this.domNode.classList.contains(QUOTED_CLASS);
    return quoted ? { ...super.formats(), [Blockquote.blotName]: true } : super.formats();
  }
}

export function quotedListRuns(quill: Quill, { index, length }: Range) {
  const runs: (Range & { quoted: boolean })[] = [];
  for (const line of quill.getLines(index, length)) {
    const quoted = line instanceof QuotableListItem && !!line.formats()[Blockquote.blotName];
    const start = Math.max(index, quill.getIndex(line));
    const end = Math.min(index + length, quill.getIndex(line) + line.length());
    const last = runs.at(-1);
    if (last?.quoted === quoted) last.length = end - last.index;
    else runs.push({ index: start, length: end - start, quoted });
  }
  return runs;
}
