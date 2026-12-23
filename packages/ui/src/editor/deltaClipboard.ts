import { Delta, type Op, type Range } from "quill/core";
import Clipboard from "quill/modules/clipboard";
import { domToMarkdown } from "../markdown";
import { quotedListRuns } from "./QuotableListItem";

export const DELTA_CLIPBOARD_TYPE = "application/x-slock-delta";

export type PasteFilter = (pasted: Delta, from: "editor" | "html") => Delta;

const LINE_SHAPES = ["blockquote", "code-block", "header", "indent", "list", "listOffset"];

// An open end is a newline added only to carry the format of a partly copied last line.
interface CopiedDelta {
  openEnd: boolean;
  ops: Op[];
}

function endFormat(pasted: Delta) {
  const last = pasted.ops.at(-1);
  return typeof last?.insert === "string" && last.insert.endsWith("\n")
    ? last.attributes
    : undefined;
}

function matchListShape(node: Node, delta: Delta) {
  if (!(node instanceof HTMLElement)) return delta;
  const indent = Number(node.dataset.indent ?? 0);
  const shape = {
    ...(indent ? { indent } : {}),
    ...(node.matches(".quote-bar") ? { blockquote: true } : {}),
  };
  if (!Object.keys(shape).length) return delta;
  return new Delta(delta.ops.map((op) => ({ ...op, attributes: { ...op.attributes, ...shape } })));
}

export default class DeltaClipboard extends Clipboard {
  filter: PasteFilter = (pasted) => pasted;
  pasting = false;

  constructor(...args: ConstructorParameters<typeof Clipboard>) {
    super(...args);
    this.addMatcher("ol, ul", matchListShape);
  }

  override convert(...args: Parameters<Clipboard["convert"]>): Delta {
    return this.filter(super.convert(...args), "html");
  }

  override onPaste(range: Range, content: { html?: string; text?: string }): void {
    this.insert(range, this.convert(content, this.quill.getFormat(range.index)));
  }

  override onCopy(range: Range) {
    const html = quotedListRuns(this.quill, range)
      .map(({ index, length, quoted }) => {
        const run = this.quill.getSemanticHTML(index, length);
        return quoted ? `<blockquote>${run}</blockquote>` : run;
      })
      .join("");
    const { body } = new DOMParser().parseFromString(html, "text/html");
    return { html, text: domToMarkdown(body) };
  }

  override onCaptureCopy(event: ClipboardEvent, isCut = false): void {
    const range = event.defaultPrevented ? null : this.quill.getSelection();
    const copied = range?.length ? this.copyDelta(range) : null;
    super.onCaptureCopy(event, isCut);
    if (copied) event.clipboardData?.setData(DELTA_CLIPBOARD_TYPE, JSON.stringify(copied));
  }

  override onCapturePaste(event: ClipboardEvent): void {
    const json = event.clipboardData?.getData(DELTA_CLIPBOARD_TYPE);
    if (!json || event.defaultPrevented || !this.quill.isEnabled()) {
      super.onCapturePaste(event);
      return;
    }
    event.preventDefault();
    const { openEnd, ops }: CopiedDelta = JSON.parse(json);
    const range = this.quill.getSelection(true);
    const pasted = this.filter(new Delta(ops), "editor");
    const splits = openEnd && !this.endsLine(range);
    this.insert(range, splits ? pasted.slice(0, pasted.length() - 1) : pasted, openEnd);
  }

  private endsLine({ index, length }: Range): boolean {
    return this.quill.getText(index + length, 1) === "\n";
  }

  private copyDelta({ index, length }: Range): CopiedDelta {
    const copied = this.quill.getContents(index, length);
    const texts = copied.ops.map((op) => (typeof op.insert === "string" ? op.insert : ""));
    const partial = texts.some((text) => text.includes("\n")) && !texts.at(-1)?.endsWith("\n");
    const [line] = this.quill.getLine(index + length);
    const shape = Object.entries(line?.formats() ?? {}).filter(([name]) =>
      LINE_SHAPES.includes(name),
    );
    if (!(partial && shape.length)) return { openEnd: false, ops: copied.ops };
    return { openEnd: true, ops: copied.insert("\n", Object.fromEntries(shape)).ops };
  }

  insert(range: Range, pasted: Delta, mayTakeOverLine = true): void {
    const format = mayTakeOverLine ? endFormat(pasted) : undefined;
    const takesOverLine = !!format && this.endsLine(range);
    const body = takesOverLine ? pasted.slice(0, pasted.length() - 1) : pasted;
    const delta = new Delta().retain(range.index).delete(range.length).concat(body);
    if (takesOverLine) {
      delta.retain(1, { indent: null, blockquote: null, list: null, ...format });
    }
    this.pasting = true;
    this.quill.updateContents(delta, "user");
    this.pasting = false;
    this.quill.setSelection(range.index + body.length(), "silent");
    this.quill.scrollSelectionIntoView();
  }
}
