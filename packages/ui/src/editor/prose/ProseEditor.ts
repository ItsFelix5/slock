import { closeHistory, history } from "prosemirror-history";
import { EditorState, type Plugin, type Transaction } from "prosemirror-state";
import { EditorView } from "prosemirror-view";
import type { EditorRange as Range, TargetBounds } from "../editorTarget";
import type { TextEditor } from "../textEditor";
import { boundsOf } from "./bounds";
import { normalizer } from "./normalize";
import { type Attributes, type Op, sliceOps } from "./opList";
import { docToOps, markAttributes, opsToDoc } from "./ops";
import { deleteRange, formatInline, formatLineWith, insertAt, totalLength } from "./opsEdit";
import { placeholderPlugin } from "./placeholder";
import { type BehaviorOptions, behaviorPlugins } from "./plugins";
import { eachLine, indexLength, indexToPos, lineAtIndex, posToIndex } from "./positions";
import { BLOCK_EMBEDS, type EditorSchema, editorSchema } from "./schema";
import { SOURCE_META, type Source, sourceOf } from "./source";
import { replaceDiff, selectionAt } from "./transactions";

export interface LineSummary {
  attributes: Attributes;
  embed: boolean;
  index: number;
  length: number;
}

export interface EditorOptions extends BehaviorOptions {
  formats: readonly string[];
  placeholder?: string;
}

export class ProseEditor implements TextEditor {
  readonly container: HTMLElement;
  readonly view: EditorView;
  readonly built: EditorSchema;
  private readonly changeListeners = new Set<(source: Source) => void>();
  private readonly selectionListeners = new Set<(range: Range | null, source: Source) => void>();
  private readonly plugins: Plugin[];

  constructor(parent: HTMLElement, options: EditorOptions) {
    this.container = parent;
    this.built = editorSchema(options.formats);
    this.plugins = [
      history({ newGroupDelay: 1000 }),
      normalizer(this.built),
      placeholderPlugin(),
      ...behaviorPlugins(this, options),
    ];
    const doc = opsToDoc(this.built, [{ insert: "\n" }]);
    this.view = new EditorView(parent, {
      attributes: { class: "rich-editor", "data-placeholder": options.placeholder ?? "" },
      dispatchTransaction: (tr) => this.dispatch(tr),
      handleDOMEvents: { keydown: (_, event) => event.key === "Escape" },
      state: EditorState.create({ doc, plugins: this.plugins, schema: this.built.schema }),
    });
  }

  get root(): HTMLElement {
    return this.view.dom;
  }

  private dispatch(tr: Transaction) {
    const before = this.view.state;
    const state = before.apply(tr);
    this.view.updateState(state);
    const source = sourceOf(tr);
    if (source === "silent") return;
    if (tr.docChanged) for (const listener of this.changeListeners) listener(source);
    if (!state.selection.eq(before.selection) || tr.docChanged) {
      const range = this.getSelection();
      for (const listener of this.selectionListeners) listener(range, source);
    }
  }

  onChange(listener: (source: Source) => void): () => void {
    this.changeListeners.add(listener);
    return () => this.changeListeners.delete(listener);
  }

  onSelection(listener: (range: Range | null, source: Source) => void): () => void {
    this.selectionListeners.add(listener);
    return () => this.selectionListeners.delete(listener);
  }

  focus() {
    this.view.focus();
  }

  isEnabled(): boolean {
    return this.view.editable;
  }

  enable(enabled: boolean) {
    this.view.setProps({ editable: () => enabled });
  }

  getLength(): number {
    return indexLength(this.view.state.doc);
  }

  getOps(index = 0, length = this.getLength() - index): Op[] {
    return sliceOps(docToOps(this.view.state.doc), index, index + length);
  }

  getText(index = 0, length = this.getLength() - index): string {
    return this.getOps(index, length)
      .map((op) => (typeof op.insert === "string" ? op.insert : ""))
      .join("");
  }

  getSelection(focus = false): Range | null {
    if (focus) this.focus();
    if (!this.view.hasFocus()) return null;
    return this.selectionRange();
  }

  selectionRange(): Range {
    const { doc, selection } = this.view.state;
    const index = posToIndex(doc, selection.from);
    return { index, length: posToIndex(doc, selection.to) - index };
  }

  setSelection(index: number, length = 0, source: Source = "api") {
    const { tr } = this.view.state;
    this.view.dispatch(
      tr.setSelection(selectionAt(tr.doc, index, length)).setMeta(SOURCE_META, source),
    );
  }

  getFormat(index?: number, length?: number): Attributes {
    const range = index === undefined ? this.selectionRange() : { index, length: length ?? 0 };
    const { doc, storedMarks } = this.view.state;
    const line = lineAtIndex(doc, range.index);
    const lineAttrs = line?.node.type.name === "line" ? line.node.attrs : {};
    const block = Object.fromEntries(Object.entries(lineAttrs).filter(([, value]) => value));
    if (range.length === 0) {
      const marks =
        index === undefined && storedMarks
          ? storedMarks
          : doc.resolve(indexToPos(doc, range.index)).marks();
      return { ...block, ...markAttributes(marks) };
    }
    const inline = this.getOps(range.index, range.length)
      .filter((op) => op.insert !== "\n")
      .map((op) => op.attributes ?? {});
    const shared = inline.reduce<Attributes>(
      (common, attrs) =>
        Object.fromEntries(Object.entries(common).filter(([key, value]) => attrs[key] === value)),
      inline[0] ?? {},
    );
    return { ...block, ...shared };
  }

  getLines(): LineSummary[] {
    const lines: LineSummary[] = [];
    eachLine(this.view.state.doc, ({ index, length, node }) => {
      const embed = node.type.name === "blockEmbed";
      lines.push({
        attributes: embed
          ? {}
          : Object.fromEntries(Object.entries(node.attrs).filter(([, value]) => value)),
        embed,
        index,
        length,
      });
    });
    return lines;
  }

  getLine(index: number): (LineSummary & { offset: number }) | undefined {
    const line = this.getLines().find((candidate) => index < candidate.index + candidate.length);
    return line && { ...line, offset: index - line.index };
  }

  alignedText(index: number, length: number): string {
    return this.getOps(index, length)
      .map(({ insert }) => {
        if (typeof insert === "string") return insert;
        return BLOCK_EMBEDS.includes(Object.keys(insert)[0] ?? "") ? "\n" : "\ufffc";
      })
      .join("");
  }

  textBefore(end: number): string {
    const line = this.getLine(end - 1);
    if (end <= 0 || !line) return "";
    const start = end - 1 - line.offset;
    return "\n".repeat(start) + this.alignedText(start, end - start);
  }

  indexAtPoint(x: number, y: number): number | undefined {
    const hit = this.view.posAtCoords({ left: x, top: y });
    return hit ? posToIndex(this.view.state.doc, hit.pos) : undefined;
  }

  indexAtNode(node: globalThis.Node): number {
    return posToIndex(this.view.state.doc, this.view.posAtDOM(node, 0));
  }

  getBounds(index: number, length = 0): TargetBounds {
    return boundsOf(this.view, this.container, index, length);
  }

  edit(change: (ops: Op[]) => Op[], source: Source = "api", selection?: Range) {
    const { state } = this.view;
    const next = opsToDoc(this.built, change(docToOps(state.doc)));
    const tr = replaceDiff(state.tr, state.doc, next).setMeta(SOURCE_META, source);
    const keep = indexLength(tr.doc) === indexLength(state.doc) ? this.selectionRange() : undefined;
    const target = selection ?? keep;
    if (target) tr.setSelection(selectionAt(tr.doc, target.index, target.length));
    if (source === "silent") tr.setMeta("addToHistory", false);
    if (source === "user") tr.scrollIntoView();
    this.view.dispatch(tr);
  }

  setOps(ops: readonly Op[], source: Source = "api") {
    const { state } = this.view;
    const tr = state.tr
      .replaceWith(0, state.doc.content.size, opsToDoc(this.built, ops).content)
      .setMeta(SOURCE_META, source)
      .setMeta("addToHistory", false);
    this.view.dispatch(tr);
  }

  replaceOps(index: number, deleteCount: number, ops: readonly Op[], source: Source = "user") {
    const end = index + totalLength(ops);
    this.edit((current) => insertAt(deleteRange(current, index, deleteCount), index, ops), source, {
      index: end,
      length: 0,
    });
    return end;
  }

  mapEmbeds(kind: string, map: (value: unknown) => unknown, source: Source = "api") {
    const { doc, tr } = this.view.state;
    doc.descendants((node, pos) => {
      if (node.type !== this.built.nodes.embed || node.attrs.kind !== kind) return;
      const value = map(node.attrs.value);
      if (value !== node.attrs.value) tr.setNodeMarkup(pos, undefined, { kind, value });
    });
    if (tr.docChanged)
      this.view.dispatch(tr.setMeta(SOURCE_META, source).setMeta("addToHistory", false));
  }

  insertText(index: number, text: string, attributes?: Attributes, source: Source = "api") {
    this.edit((ops) => insertAt(ops, index, [{ attributes, insert: text }]), source);
  }

  insertEmbed(index: number, kind: string, value: unknown, source: Source = "api") {
    this.edit((ops) => insertAt(ops, index, [{ insert: { [kind]: value } }]), source);
  }

  deleteText(index: number, length: number, source: Source = "api") {
    this.edit((ops) => deleteRange(ops, index, length), source);
  }

  formatText(index: number, length: number, attributes: Attributes, source: Source = "api") {
    this.edit(
      (ops) =>
        Object.entries(attributes).reduce(
          (next, [name, value]) => formatInline(next, index, length, name, value),
          ops,
        ),
      source,
    );
  }

  formatLine(index: number, length: number, name: string, value: unknown, source: Source = "api") {
    this.edit((ops) => formatLineWith(ops, index, length, name, value, this.built.custom), source);
  }

  format(name: string, value: unknown, source: Source = "api") {
    const range = this.selectionRange();
    if (range.length === 0 && this.built.schema.marks[name]) {
      const type = this.built.schema.marks[name];
      const marks = this.view.state.storedMarks ?? this.view.state.selection.$from.marks();
      const without = type.removeFromSet(marks);
      const next = value ? type.create().addToSet(without) : without;
      this.view.dispatch(this.view.state.tr.setStoredMarks(next).setMeta(SOURCE_META, source));
      return;
    }
    if (this.built.schema.marks[name] || name === "link" || name === "link_button") {
      this.formatText(range.index, range.length, { [name]: value }, source);
    } else this.formatLine(range.index, range.length, name, value, source);
    this.setSelection(range.index, range.length, "silent");
  }

  endHistoryGroup() {
    this.view.dispatch(closeHistory(this.view.state.tr));
  }

  clearHistory() {
    const { doc, selection } = this.view.state;
    this.view.updateState(
      EditorState.create({ doc, plugins: this.plugins, schema: this.built.schema, selection }),
    );
  }

  destroy() {
    this.view.destroy();
  }
}
