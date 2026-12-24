import type { Node } from "prosemirror-model";
import { Plugin } from "prosemirror-state";
import { embedSpec } from "./embeds";
import type { EditorSchema } from "./schema";
import { sourceOf } from "./source";

function embedCopy(node: Node): string {
  return embedSpec(node.attrs.kind).render(node.attrs.value).dataset.copy ?? "";
}

function plainCodeLine(node: Node, schema: EditorSchema["schema"]): Node | undefined {
  let dirty = false;
  const children: Node[] = [];
  node.forEach((child) => {
    if (child.marks.length || !child.isText) dirty = true;
    const text = child.isText ? (child.text ?? "") : embedCopy(child);
    if (text) children.push(schema.text(text));
  });
  return dirty ? node.type.create(node.attrs, children) : undefined;
}

function continuesList(line: Node, previous: Node | undefined): boolean {
  return (
    previous?.type.name === "line" &&
    line.attrs.list === previous.attrs.list &&
    line.attrs.indent === previous.attrs.indent &&
    line.attrs.blockquote === previous.attrs.blockquote
  );
}

export function normalizer({ nodes, schema }: EditorSchema): Plugin {
  return new Plugin({
    appendTransaction(transactions, _old, state) {
      if (!transactions.some((tr) => tr.docChanged)) return null;
      const userEdit = transactions.some((tr) => tr.docChanged && sourceOf(tr) === "user");
      const { tr } = state;
      let previous: Node | undefined;
      state.doc.forEach((node, offset) => {
        if (node.type.name === "line") {
          const fixed = node.attrs["code-block"] ? plainCodeLine(node, schema) : undefined;
          if (fixed) {
            tr.replaceWith(tr.mapping.map(offset), tr.mapping.map(offset + node.nodeSize), fixed);
          } else if (
            userEdit &&
            node.attrs.listOffset &&
            (node.attrs.list !== "ordered" || continuesList(node, previous))
          ) {
            tr.setNodeMarkup(tr.mapping.map(offset), undefined, { ...node.attrs, listOffset: 0 });
          }
        }
        previous = node;
      });
      if (state.doc.lastChild?.type.name !== "line") {
        tr.insert(tr.doc.content.size, nodes.line.create());
      }
      return tr.docChanged ? tr : null;
    },
  });
}
