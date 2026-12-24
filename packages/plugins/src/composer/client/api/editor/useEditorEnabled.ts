import type { ProseEditor } from "@slock/ui/editor/prose";
import { type Accessor, createEffect } from "solid-js";

export function useEditorEnabled(
  editor: Accessor<ProseEditor | undefined>,
  disabled: Accessor<boolean | undefined>,
) {
  createEffect(
    () => ({ disabled: disabled(), editor: editor() }),
    (state) => void state.editor?.enable(!state.disabled),
  );
}
