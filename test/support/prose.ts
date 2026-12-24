import type { Op } from "../../packages/ui/src/editor/prose/opList";
import { type EditorOptions, ProseEditor } from "../../packages/ui/src/editor/prose/ProseEditor";

export interface Modifiers {
  mod?: boolean;
  shift?: boolean;
}

export function mountProse(ops: Op[] = [], options: Partial<EditorOptions> = {}): ProseEditor {
  const parent = document.body.appendChild(document.createElement("div"));
  const editor = new ProseEditor(parent, { formats: [], ...options });
  if (ops.length) editor.setOps(ops);
  editor.focus();
  return editor;
}

export function pressKey(editor: ProseEditor, key: string, modifiers: Modifiers = {}) {
  const event = new KeyboardEvent("keydown", {
    bubbles: true,
    cancelable: true,
    ctrlKey: modifiers.mod,
    key,
    shiftKey: modifiers.shift,
  });
  editor.root.dispatchEvent(event);
  return event;
}

export function typeText(editor: ProseEditor, text: string) {
  const { view } = editor;
  for (const char of text) {
    if (pressKey(editor, char).defaultPrevented) continue;
    const { from, to } = view.state.selection;
    const insert = () => view.state.tr.insertText(char, from, to);
    const handled = view.someProp("handleTextInput", (handle) =>
      handle(view, from, to, char, insert),
    );
    if (!handled) view.dispatch(insert());
  }
}
