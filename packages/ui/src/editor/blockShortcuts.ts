import type { LinePrefixFormat } from "./formats";
import type Quill from "./quill";
import type { Range } from "./quill";

export function bindLinePrefix(editor: Quill, { prefix, length, format, value }: LinePrefixFormat) {
  editor.keyboard.addBinding({ key: " " }, { prefix, offset: length }, (range: Range) => {
    editor.deleteText(range.index - length, length);
    editor.formatLine(range.index - length, 1, format, value);
    return false;
  });
}
