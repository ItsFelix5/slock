import { service } from "@slock/core/solid";
import { focusPaneById, inside, useEscapeClose, useShortcut } from "@slock/ui";
import type { ProseEditor } from "@slock/ui/editor/prose";

const focusRegistry = service("messages.focus");
const panesStore = service("shell.panes");

export function useComposerShortcuts(deps: {
  dismissPreviews: () => void;
  editing: () => boolean;
  focusEditor: () => void;
  hasPreviews: () => boolean;
  paneId: () => string | undefined;
  editor: () => ProseEditor | undefined;
  toggleDrafts: () => void;
}) {
  const paneFocused = () =>
    !deps.editing() && !!deps.paneId() && panesStore.focusedPaneId() === deps.paneId();
  useShortcut({
    combo: { key: "i" },
    enabled: paneFocused,
    handler: deps.focusEditor,
    id: "composer.focus",
    label: "Focus the message box",
    scope: "composer",
    group: "Message box",
  });
  useShortcut({
    allowInInputs: true,
    combo: { alt: true, key: "d", mod: true },
    enabled: paneFocused,
    handler: deps.toggleDrafts,
    id: "composer.drafts",
    label: "Browse saved drafts",
    scope: "composer",
    group: "Message box",
  });
  useShortcut({
    allowInInputs: true,
    combo: { alt: true, key: "p", mod: true },
    enabled: () => paneFocused() && deps.hasPreviews(),
    handler: deps.dismissPreviews,
    id: "composer.dismissPreviews",
    label: "Remove link previews",
    scope: "composer",
    group: "Message box",
  });
  useShortcut({
    allowInInputs: true,
    combo: { key: "ArrowUp" },
    enabled: () => !deps.editing() && (deps.editor()?.getLength() ?? 2) <= 1,
    handler: () => {
      const id = deps.paneId();
      if (id) focusRegistry.editLastInPane(id);
    },
    id: "composer.editLast",
    label: "Edit your last message",
    scope: "composer",
    group: "Message box",
    target: inside(() => deps.editor()?.root),
  });
  useEscapeClose(
    () => {
      const id = deps.paneId();
      if (id) focusPaneById(id);
    },
    () => !deps.editing() && document.activeElement === deps.editor()?.root,
  );
}
