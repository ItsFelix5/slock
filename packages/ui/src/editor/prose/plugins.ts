import type { Plugin } from "prosemirror-state";
import type { LinePrefixFormat } from "../formats";
import { autoformatPlugin } from "./autoformat";
import { autolinkPlugin } from "./autolink";
import { checklistPlugin } from "./checklist";
import { clipboardPlugin, type PasteHandlers } from "./clipboard";
import { editorKeymap } from "./keymap";
import type { ProseEditor } from "./ProseEditor";

export interface BehaviorOptions extends PasteHandlers {
  checklists?: boolean;
  extended?: boolean;
  linePrefixes?: LinePrefixFormat[];
}

export function behaviorPlugins(editor: ProseEditor, options: BehaviorOptions): Plugin[] {
  const { custom } = editor.built;
  return [
    ...editorKeymap(editor, { custom, extended: !!options.extended }),
    autoformatPlugin(editor, {
      checklists: !!options.checklists,
      custom,
      linePrefixes: options.linePrefixes ?? [],
    }),
    autolinkPlugin(),
    checklistPlugin(editor),
    clipboardPlugin(editor, options),
  ];
}
