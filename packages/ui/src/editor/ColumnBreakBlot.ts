import { BlockEmbed } from "quill/blots/block";
import Quill, { type Range } from "./quill";
import { asElement } from "./quillText";

const COLUMN_BREAK_PREFIX = /^\|\|$/;

export default class ColumnBreakBlot extends BlockEmbed {
  static override blotName = "columnBreak";
  static override tagName = "column-break";

  static override create(value: unknown) {
    const node = asElement(super.create(value), "columnBreak");
    node.contentEditable = "false";
    return node;
  }

  static bindShortcut(editor: Quill) {
    editor.keyboard.addBinding(
      { key: "|" },
      { prefix: COLUMN_BREAK_PREFIX, offset: 2 },
      (range: Range) => {
        const at = range.index - 2;
        editor.deleteText(at, 2);
        editor.insertEmbed(at, ColumnBreakBlot.blotName, true, "user");
        editor.setSelection(at + 1, 0, "silent");
        return false;
      },
    );
  }
}

Quill.register(ColumnBreakBlot);
