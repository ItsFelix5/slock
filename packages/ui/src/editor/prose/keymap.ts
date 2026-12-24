import { baseKeymap } from "prosemirror-commands";
import { redo, undo } from "prosemirror-history";
import { keymap } from "prosemirror-keymap";
import type { Command, Plugin } from "prosemirror-state";
import {
  backspaceBlockEmbed,
  backspaceInline,
  type CommandOptions,
  exitBlockBackspace,
  exitTag,
  leaveEndBlock,
  newline,
  outdentBackspace,
  tab,
} from "./commands";
import type { ProseEditor } from "./ProseEditor";

export function editorKeymap(editor: ProseEditor, options: CommandOptions): Plugin[] {
  const run =
    (...commands: ((editor: ProseEditor) => boolean)[]): Command =>
    () =>
      commands.some((command) => command(editor));
  const nativeBackspace = baseKeymap.Backspace;
  const backspace: Command = (state, dispatch, view) =>
    run(outdentBackspace, backspaceBlockEmbed, backspaceInline, (e) =>
      exitBlockBackspace(e, options),
    )(state, dispatch, view) || !!nativeBackspace?.(state, dispatch, view);
  const insertNewline = run((e) => newline(e, options));
  return [
    keymap({
      ArrowDown: run((e) => leaveEndBlock(e, options)),
      ...(editor.built.formats.has("tag")
        ? {
            ArrowLeft: run((e) => exitTag(e, "left")),
            ArrowRight: run((e) => exitTag(e, "right")),
          }
        : {}),
      Backspace: backspace,
      Enter: insertNewline,
      "Mod-y": redo,
      "Ctrl-y": redo,
      "Mod-z": undo,
      "Shift-Enter": insertNewline,
      "Shift-Mod-z": redo,
      "Shift-Tab": run((e) => tab(e, true)),
      Tab: run((e) => tab(e, false)),
    }),
    keymap(baseKeymap),
  ];
}
