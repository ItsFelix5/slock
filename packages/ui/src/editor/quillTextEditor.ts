import type Quill from "./quill";
import { Delta } from "./quill";
import { textBefore } from "./quillText";
import type { TextEditor } from "./textEditor";

export function quillTextEditor(quill: Quill): TextEditor {
  return {
    getFormat: (index) => quill.getFormat(index),
    getLength: () => quill.getLength(),
    getSelection: () => quill.getSelection(),
    mapEmbeds(kind, map) {
      let index = 0;
      let delta = new Delta();
      for (const op of quill.getContents().ops) {
        const embed = typeof op.insert === "object" ? op.insert[kind] : undefined;
        const mapped = embed === undefined ? undefined : map(embed);
        if (mapped !== undefined && mapped !== embed) {
          delta = delta
            .retain(index)
            .delete(1)
            .insert({ [kind]: mapped }, op.attributes);
          index = 0;
          continue;
        }
        index += typeof op.insert === "string" ? op.insert.length : 1;
      }
      if (delta.length()) quill.updateContents(delta, "silent");
    },
    onChange(listener) {
      const handler = (_delta: unknown, _old: unknown, source: "api" | "silent" | "user") =>
        listener(source);
      quill.on("text-change", handler);
      return () => quill.off("text-change", handler);
    },
    replaceOps(index, deleteCount, ops, source = "user") {
      const inserted = new Delta([...ops]);
      quill.updateContents(new Delta().retain(index).delete(deleteCount).concat(inserted), source);
      const end = index + inserted.length();
      quill.setSelection(end, 0);
      return end;
    },
    root: quill.root,
    setSelection: (index, length, source) => quill.setSelection(index, length, source),
    textBefore: (index) => textBefore(quill, index),
  };
}
