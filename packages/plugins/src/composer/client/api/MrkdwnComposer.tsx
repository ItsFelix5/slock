import type { ChannelId } from "@slock/types";
import type { ProseEditor } from "@slock/ui/editor/prose";
import RichEditor from "@slock/ui/editor/RichEditor";
import { createEffect, createSignal, onCleanup, Show } from "solid-js";
import { mrkdwnText } from "../lib/deltaLines";
import { createEditorPlugins } from "../lib/editorPlugins";
import ComposerSuggestPopover from "./editor/ComposerSuggestPopover";
import MentionHoverCard from "./editor/MentionHoverCard";
import { createMentionHoverController } from "./editor/mentionHover";
import { useMentionResolution } from "./editor/mentionResolution";
import {
  insertSuggestionAt,
  loadMrkdwnIntoEditor,
  pasteBlocksClipboard,
} from "./editor/mrkdwnInsert";
import {
  createSuggestionController,
  syncSuggestionsAfterChange,
} from "./editor/suggestionController";
import type { SuggestState } from "./editor/suggestTypes";
import { suggestOpen } from "./editor/suggestTypes";
import { useEditorEnabled } from "./editor/useEditorEnabled";
import { useSuggestShortcuts } from "./editor/useSuggestShortcuts";
import { useSuggestUi } from "./editor/useSuggestUi";
import "./MrkdwnComposer.css";

export default function MrkdwnComposer(props: {
  id: string;
  value: string;
  onInput: (value: string) => void;
  onBlur?: () => void;
  placeholder?: string;
  disabled?: boolean;
  multiline?: boolean;
  channelId?: ChannelId;
}) {
  const [editor, setEditor] = createSignal<ProseEditor>();
  let caretIndex = 0;
  let lastEmitted: string | undefined;
  const [suggest, setSuggest] = createSignal<SuggestState | null>(null);
  const resolveMention = useMentionResolution(editor);
  const mentionHover = createMentionHoverController();
  const editorPlugins = createEditorPlugins(editor);

  const disposers: Array<() => void> = [];
  onCleanup(() => {
    for (const dispose of disposers.splice(0)) dispose();
  });

  let rootRef: HTMLDivElement | undefined;
  let suggestPopoverRef: HTMLDivElement | undefined;

  const suggestions = createSuggestionController({
    applyTextSuggestion: (item, state) => {
      const current = editor();
      if (!current) return;
      caretIndex = insertSuggestionAt(
        current,
        state.start,
        caretIndex - state.start,
        item,
        state.kind,
      );
      current.setSelection(caretIndex, 0, "silent");
    },
    channelId: () => props.channelId,
    includeBroadcastMentions: false,
    includeCommands: false,
    setSuggest,
    suggest,
  });

  useSuggestUi(() => suggestPopoverRef, suggest, setSuggest);

  createEffect(
    () => ({ current: editor(), value: props.value }),
    ({ current, value }) => {
      if (!current || value === lastEmitted) return;
      lastEmitted = value;
      loadMrkdwnIntoEditor(current, value, resolveMention);
    },
  );

  useEditorEnabled(editor, () => props.disabled);

  const onFocusOut = () => {
    queueMicrotask(() => {
      if (rootRef?.contains(document.activeElement)) return;
      setSuggest(null);
      props.onBlur?.();
    });
  };

  useSuggestShortcuts({ setSuggest, suggest, suggestions });

  return (
    <div
      class={["mrkdwn-composer", { disabled: props.disabled, multiline: props.multiline }]}
      onFocusOut={onFocusOut}
      ref={rootRef}
    >
      <RichEditor
        extendedFormats={false}
        id={props.id}
        onPasteText={(e, event) => pasteBlocksClipboard(e, event, resolveMention)}
        onReady={(e) => {
          loadMrkdwnIntoEditor(e, props.value, resolveMention);
          lastEmitted = props.value;
          disposers.push(
            mentionHover.bind(e),
            ...editorPlugins.bind(e),
            e.onChange(() => {
              const next = mrkdwnText(e.getOps());
              lastEmitted = next;
              props.onInput(next);
              syncSuggestionsAfterChange(e, suggestions, (index) => {
                caretIndex = index;
              });
            }),
          );
          setEditor(e);
        }}
        onSubmit={props.multiline ? undefined : () => editor()?.root.blur()}
        placeholder={props.placeholder}
      />
      <MentionHoverCard hoverIntent={mentionHover.hoverIntent} state={mentionHover.state} />
      {editorPlugins.popover()}
      <Show when={suggestOpen(suggest()) ? suggest() : undefined}>
        {(state) => (
          <ComposerSuggestPopover
            onHover={suggestions.setActiveSuggestion}
            onPick={suggestions.applySuggestion}
            ref={(el) => {
              suggestPopoverRef = el;
            }}
            state={state()}
          />
        )}
      </Show>
    </div>
  );
}
