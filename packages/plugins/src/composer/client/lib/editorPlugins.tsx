import { getHost } from "@slock/core/solid";
import type { ProseEditor } from "@slock/ui/editor/prose";
import type { JSX } from "@solidjs/web";
import { createSignal, Show } from "solid-js";
import type { ComposerEditor, ComposerProps } from "../api";

export function createEditorPlugins(
  getEditor: () => ProseEditor | undefined,
  props?: ComposerProps,
) {
  const [popover, setPopover] = createSignal<(close: () => void) => JSX.Element>();
  const host: ComposerEditor = {
    editor: getEditor,
    props,
    showPopover: (render) => setPopover(() => render),
  };

  return {
    bind(editor: ProseEditor): Array<() => void> {
      return getHost()
        .items("composer.editor")
        .flatMap((bind) => bind(editor, host) ?? []);
    },
    editor: host,
    popover: () => (
      <Show when={popover()}>
        {(render) => <div class="composer-popover">{render()(() => setPopover(undefined))}</div>}
      </Show>
    ),
  };
}
