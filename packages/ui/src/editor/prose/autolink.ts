import { type EditorState, Plugin, type Transaction } from "prosemirror-state";
import { ReplaceStep } from "prosemirror-transform";
import { BARE_URL_RE, BOUNDARY_RE, urlBefore } from "../linkUrls";
import type { ProseEditor } from "./ProseEditor";
import { indexToPos, lineAtIndex, posToIndex } from "./positions";
import { SOURCE_META, sourceOf } from "./source";

const TEXT_ARGS = ["\n", "\ufffc"] as const;

function insertedLength(transactions: readonly Transaction[]): number {
  let total = 0;
  for (const tr of transactions) {
    tr.steps.forEach((step, i) => {
      const before = tr.docs[i];
      if (!(step instanceof ReplaceStep && before)) return;
      const inserted = step.slice.content.textBetween(0, step.slice.content.size, ...TEXT_ARGS);
      if (inserted !== before.textBetween(step.from, step.to, ...TEXT_ARGS))
        total += inserted.length;
    });
  }
  return total;
}

function linkTransaction(state: EditorState, index: number, afterBoundaryOnly: boolean) {
  const { doc, schema } = state;
  const { link } = schema.marks;
  if (!link) return null;
  const line = lineAtIndex(doc, index);
  const previous =
    line && index === line.index && index > 0 ? lineAtIndex(doc, index - 1) : undefined;
  const origin = (previous ?? line)?.index ?? index;
  const text = doc.textBetween(indexToPos(doc, origin), indexToPos(doc, index), ...TEXT_ARGS);
  if (afterBoundaryOnly && !BOUNDARY_RE.test(text.at(-1) ?? "")) return null;
  const found = urlBefore(text, text.length);
  if (!found) return null;
  const from = indexToPos(doc, origin + found.start);
  const to = indexToPos(doc, origin + found.end);
  const { code } = schema.marks;
  const blocked =
    doc.rangeHasMark(from, to, link) ||
    (code && doc.rangeHasMark(from, to, code)) ||
    lineAtIndex(doc, origin + found.start)?.node.attrs["code-block"];
  return blocked ? null : state.tr.addMark(from, to, link.create({ href: found.url }));
}

export function autolinkPlugin(): Plugin {
  return new Plugin({
    appendTransaction(transactions, _old, state) {
      if (!transactions.some((tr) => tr.docChanged && sourceOf(tr) === "user")) return null;
      const index = posToIndex(state.doc, state.selection.head);
      return (
        linkTransaction(state, index, insertedLength(transactions) <= 1)?.setMeta(
          SOURCE_META,
          "api",
        ) ?? null
      );
    },
  });
}

export function linkifyBeforeSubmit(editor: ProseEditor) {
  const index = editor.getSelection()?.index ?? editor.getLength();
  const tr = linkTransaction(editor.view.state, index, false);
  if (tr) editor.view.dispatch(tr.setMeta(SOURCE_META, "api"));
}

export function linkifySelectionPaste(editor: ProseEditor, url: string): boolean {
  const trimmed = url.trim();
  const selection = editor.getSelection();
  if (!(BARE_URL_RE.test(trimmed) && selection && selection.length > 0)) return false;
  editor.formatText(selection.index, selection.length, { link: trimmed }, "user");
  editor.setSelection(selection.index + selection.length, 0, "silent");
  return true;
}
