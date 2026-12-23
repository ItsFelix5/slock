import { Slot, service } from "@slock/core/solid";
import type { DraftBody, SlackFile } from "@slock/types";
import { InlineFeedback, useEscapeClose } from "@slock/ui";
import QuillEditor from "@slock/ui/editor/QuillEditor";
import type Quill from "@slock/ui/editor/quill";
import { createMemo, createSignal, onCleanup, Show, untrack } from "solid-js";
import "./Composer.css";
import { draftCacheKey } from "@slock/plugins/drafts/client/api";
import { composerFeedbackKey } from "@slock/plugins/slash-commands/client/api";
import ComposerSuggestPopover from "../api/editor/ComposerSuggestPopover";
import MentionHoverCard from "../api/editor/MentionHoverCard";
import { createMentionHoverController } from "../api/editor/mentionHover";
import { useMentionResolution } from "../api/editor/mentionResolution";
import {
  insertSuggestionAt,
  loadMrkdwnIntoQuill,
  pasteBlocksClipboard,
} from "../api/editor/mrkdwnInsert";
import {
  createSuggestionController,
  syncSuggestionsAfterChange,
} from "../api/editor/suggestionController";
import { type SuggestState, suggestOpen } from "../api/editor/suggestTypes";
import { useSuggestShortcuts } from "../api/editor/useSuggestShortcuts";
import { useSuggestUi } from "../api/editor/useSuggestUi";
import { createComposerSubmitHandler } from "../composerSubmit";
import type { ComposerProps } from "../composerTypes";
import { uploadAll } from "../lib/attachUpload";
import { previewableLinks } from "../lib/blockLinks";
import { mrkdwnText } from "../lib/deltaLines";
import { createEditAttachments } from "../lib/editAttachments";
import { createEditorPlugins } from "../lib/editorPlugins";
import { wireHeaderLimit } from "../lib/headerLimit";
import { withoutPendingImages } from "../lib/inlineImages";
import { lineBlockFormats, lineBlockShortcuts } from "../lib/lineBlocks";
import { createLinkPreviews } from "../lib/linkPreviews";
import { createPendingFileState } from "../lib/pendingFiles";
import { buildRichTextBlocks } from "../lib/richTextBuild";
import { loadRichTextIntoQuill } from "../lib/richTextLoad";
import { useComposerShortcuts } from "../lib/useComposerShortcuts";
import { createInlineImages } from "../lib/useInlineImages";
import ComposerCards from "./attachments/ComposerCards";
import ComposerAttachMenu from "./ComposerAttachMenu";
import ComposerReplyRow from "./ComposerReplyRow";
import DraftWarning from "./DraftWarning";
import DraftsMenu from "./popovers/DraftsMenu";

const feedback = service("feedback");
const composer = service("composer");
const drafts = service("drafts");

export default function Composer(props: ComposerProps) {
  let quill: Quill | undefined;
  let rootRef: HTMLDivElement | undefined;
  let suggestPopoverRef: HTMLDivElement | undefined;
  let caretIndex = 0;
  const disposers: Array<() => void> = [];
  onCleanup(() => {
    for (const dispose of disposers.splice(0)) dispose();
  });
  const [sending, setSending] = createSignal(false);
  const [dragOver, setDragOver] = createSignal(false);
  const [menuOpen, setMenuOpen] = createSignal(false);
  const [suggest, setSuggest] = createSignal<SuggestState | null>(null);
  const [draftsMenuOpen, setDraftsMenuOpen] = createSignal(false);
  const resolveMention = useMentionResolution(() => quill);
  const mentionHover = createMentionHoverController();
  const editorPlugins = createEditorPlugins(() => quill, props);

  useEscapeClose(
    () => props.editing?.onCancel(),
    () => !!props.editing,
  );
  useSuggestUi(() => suggestPopoverRef, suggest, setSuggest);

  useComposerShortcuts({
    dismissPreviews: () => linkPreviews.dismissAll(),
    editing: () => !!props.editing,
    focusEditor: () => quill?.focus(),
    hasPreviews: () => linkPreviews.previews().length > 0,
    paneId: () => props.paneId,
    quill: () => quill,
    toggleDrafts: () => setDraftsMenuOpen((open) => !open),
  });

  const feedbackKey = () => composerFeedbackKey(props.threadTs ?? props.channelId);

  const [existingFiles, setExistingFiles] = createSignal<SlackFile[]>(
    () => props.editing?.initialFiles ?? [],
  );

  const editAttachments = createEditAttachments(() => props.editing?.initialAttachments);

  const pendingFiles = createPendingFileState({
    disabled: sending,
    draftKey: () => (props.editing ? undefined : draftCacheKey(props.channelId, props.threadTs)),
    store: composer.pendingFiles,
  });

  const [edits, setEdits] = createSignal(0);
  const [editorReady, setEditorReady] = createSignal(false);
  const editorOps = createMemo(() => {
    edits();
    return quill?.getContents().ops ?? [];
  });
  const text = createMemo(() => mrkdwnText(editorOps()));
  const editorBlocks = createMemo(() => buildRichTextBlocks(editorOps()));
  const draftBlocks = createMemo(() => withoutPendingImages(editorBlocks()));
  const inlineImages = createInlineImages(pendingFiles.files, editorOps, () => quill);
  const [dismissed, setDismissed] = createSignal<ReadonlySet<string>>(new Set());

  const linkPreviews = createLinkPreviews({
    blocks: editorBlocks,
    channelId: () => props.channelId,
    dismissed,
    enabled: () => !props.editing,
    onDismiss: (urls) => setDismissed((known) => new Set([...known, ...urls])),
  });

  const draftBody = createMemo<DraftBody>(() => ({
    blocks: draftBlocks(),
    files: [...existingFiles(), ...pendingFiles.saved()],
    unfurl: linkPreviews.shown(),
  }));

  const loadIntoEditor = (body: DraftBody) => {
    const editor = quill;
    if (!editor) return;
    untrack(() => {
      loadRichTextIntoQuill(editor, body.blocks, resolveMention);
      const uploaded = new Set(pendingFiles.saved().map((file) => file.id));
      setExistingFiles(body.files.filter((file) => !uploaded.has(file.id)));
      setDismissed(
        new Set(previewableLinks(body.blocks).filter((url) => !body.unfurl.includes(url))),
      );
    });
  };

  const draftState = untrack(() => props.editing)
    ? undefined
    : drafts.createComposerState({
        body: draftBody,
        channelId: () => props.channelId,
        hasFiles: () => pendingFiles.files().length > 0 || existingFiles().length > 0,
        loadIntoEditor,
        ready: editorReady,
        restoreFiles: pendingFiles.add,
        threadTs: () => props.threadTs,
      });

  const handleSubmit = createComposerSubmitHandler<ReturnType<Quill["getContents"]>>({
    channelId: () => props.channelId,
    clearDraftAfterSend: (postedDraftId, sharedFiles) => {
      setDismissed(new Set<string>());
      return (
        draftState?.clearAfterSend(pendingFiles, postedDraftId, sharedFiles) ?? Promise.resolve()
      );
    },
    draft: () => draftState?.current(),
    editing: () => props.editing,
    existingFiles,
    feedbackKey,
    getQuill: () => quill,
    keepFailed: drafts.keepFailed,
    linkPreviews,
    onSent: () => props.replyTo?.onSent(),
    pendingFiles,
    removedAttachmentIds: editAttachments.removed,
    replyTo: () => props.replyTo,
    sending,
    setExistingFiles,
    setSending,
    threadTs: () => props.threadTs,
  });

  const suggestions = createSuggestionController({
    applyTextSuggestion: (item, state) => {
      if (!quill) return;
      caretIndex = insertSuggestionAt(
        quill,
        state.start,
        caretIndex - state.start,
        item,
        state.kind,
      );
      quill.setSelection(caretIndex, 0);
      if (item.kind === "template" && item.files?.length) {
        setExistingFiles((files) => [...files, ...(item.files ?? [])]);
      }
    },
    channelId: () => props.channelId,
    includeCommands: !props.editing,
    setSuggest,
    suggest,
  });

  useSuggestShortcuts({ setSuggest, suggest, suggestions });

  const activeFeedback = () => feedback.get(feedbackKey());

  return (
    <div
      ref={rootRef}
      class={[
        "composer composer-frame surface-popover field-surface",
        {
          "composer-editing": !!props.editing,
          "composer-sending": !!props.editing && sending(),
          "composer-failed": !!draftState?.failed(),
          "drag-over": dragOver(),
        },
      ]}
      onDragLeave={() => setDragOver(false)}
      onDragOver={(e) => {
        e.preventDefault();
        setDragOver(true);
      }}
      onDrop={(e) => {
        e.preventDefault();
        setDragOver(false);
        if (!inlineImages.drop(e) && e.dataTransfer?.files.length) {
          pendingFiles.add(e.dataTransfer.files);
        }
      }}
    >
      <Show when={props.replyTo}>{(replyTo) => <ComposerReplyRow replyTo={replyTo()} />}</Show>
      <InlineFeedback class="composer-feedback truncate" feedback={activeFeedback()} />
      <Show when={!props.editing}>
        <Slot {...props} point="composer.notice" />
      </Show>
      <Show when={draftState?.syncError()}>
        <DraftWarning onRetry={() => draftState?.retrySync()} />
      </Show>
      <ComposerCards
        disabled={sending()}
        existingFiles={existingFiles()}
        focusEditor={() => quill?.focus()}
        inlineKeys={inlineImages.keys()}
        onInline={inlineImages.insert}
        onRemoveExisting={(id) => setExistingFiles((files) => files.filter((f) => f.id !== id))}
        onRemovePreview={(preview) =>
          props.editing ? editAttachments.remove(preview) : linkPreviews.dismiss(preview.url)
        }
        pendingFiles={pendingFiles}
        previews={props.editing ? editAttachments.previews() : linkPreviews.previews()}
        root={() => rootRef}
      />
      <div class="composer-row">
        <ComposerAttachMenu
          onFilesSelected={(files) => pendingFiles.add(files)}
          editor={editorPlugins.editor}
          onOpenChange={setMenuOpen}
          open={menuOpen()}
        />
        <div class="composer-input-wrap flex-align-center">
          <QuillEditor
            checklists
            linkButtons
            lineFormats={lineBlockFormats()}
            linePrefixes={lineBlockShortcuts()}
            onPasteFiles={(files) => pendingFiles.add(files)}
            onPasteText={(q, event) => pasteBlocksClipboard(q, event, resolveMention)}
            onReady={(q) => {
              quill = q;
              const initialBlocks = props.editing?.initialBlocks;
              const initial = props.editing?.initialText;
              if (initialBlocks?.length) loadRichTextIntoQuill(q, initialBlocks, resolveMention);
              else if (initial) loadMrkdwnIntoQuill(q, initial, resolveMention);
              if (props.editing) {
                q.focus();
                q.setSelection(q.getLength(), 0);
              }
              setEdits((count) => count + 1);
              wireHeaderLimit(q);
              disposers.push(mentionHover.bind(q), ...editorPlugins.bind(q));
              q.on("text-change", () => {
                setEdits((count) => count + 1);
                syncSuggestionsAfterChange(
                  q,
                  suggestions,
                  (index) => {
                    caretIndex = index;
                  },
                  true,
                );
              });
              setEditorReady(true);
            }}
            onSubmit={handleSubmit}
            placeholder={props.placeholder ?? "message…"}
          />
          <MentionHoverCard hoverIntent={mentionHover.hoverIntent} state={mentionHover.state} />
          {editorPlugins.popover()}
          <Show when={draftsMenuOpen()}>
            <DraftsMenu
              hasContent={!!text().trim() || pendingFiles.files().length > 0}
              onClose={() => setDraftsMenuOpen(false)}
              onDelete={(entry) => draftState?.remove(entry) ?? Promise.resolve()}
              onSaveAndStartNew={() => void draftState?.saveAndStartNew()}
              onSaveAs={async (action, name) => {
                if (!quill) return;
                const blocks = draftBlocks();
                const uploaded = await uploadAll(pendingFiles.files());
                action.save(name, { blocks, files: [...existingFiles(), ...uploaded] });
              }}
              onSwitchTo={(entry) => draftState?.switchTo(entry)}
              stack={draftState?.stack() ?? []}
            />
          </Show>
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
        <Show when={!props.editing}>
          <Slot {...props} point="composer.trailing" text={text()} />
        </Show>
      </div>
    </div>
  );
}
