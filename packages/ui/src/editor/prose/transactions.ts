import type { Node } from "prosemirror-model";
import { NodeSelection, type Selection, TextSelection, type Transaction } from "prosemirror-state";
import { indexToPos } from "./positions";

export function selectionAt(doc: Node, index: number, length: number): Selection {
  const from = indexToPos(doc, index);
  const node = length === 1 ? doc.nodeAt(from) : null;
  if (node?.type.name === "blockEmbed") return NodeSelection.create(doc, from);
  return TextSelection.between(doc.resolve(from), doc.resolve(indexToPos(doc, index + length)));
}

export function replaceDiff(tr: Transaction, current: Node, next: Node): Transaction {
  const start = current.content.findDiffStart(next.content);
  if (start === null) return tr;
  const ends = current.content.findDiffEnd(next.content);
  if (!ends) return tr;
  let { a: endA, b: endB } = ends;
  const overlap = start - Math.min(endA, endB);
  if (overlap > 0) {
    endA += overlap;
    endB += overlap;
  }
  tr.replace(start, endA, next.slice(start, endB));
  if (!tr.doc.eq(next)) tr.replaceWith(0, tr.doc.content.size, next.content);
  return tr;
}
