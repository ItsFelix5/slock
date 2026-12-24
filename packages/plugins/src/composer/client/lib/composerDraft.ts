import { service } from "@slock/core/solid";
import type { Block, DraftBody, SlackFile } from "@slock/types";
import type { ProseEditor } from "@slock/ui/editor/prose";
import { type Accessor, createMemo, createSignal, type Setter, untrack } from "solid-js";
import type { useMentionResolution } from "../api/editor/mentionResolution";
import type { ComposerProps } from "../composerTypes";
import { previewableLinks } from "./blockLinks";
import { createLinkPreviews } from "./linkPreviews";
import type { createPendingFileState } from "./pendingFiles";
import { loadRichTextIntoEditor } from "./richTextLoad";

const drafts = service("drafts");

export function createComposerDraft(deps: {
  draftBlocks: Accessor<Block[]>;
  editorBlocks: Accessor<Block[]>;
  editorReady: Accessor<boolean>;
  existingFiles: Accessor<SlackFile[]>;
  getEditor: () => ProseEditor | undefined;
  pendingFiles: ReturnType<typeof createPendingFileState>;
  props: ComposerProps;
  resolveMention: ReturnType<typeof useMentionResolution>;
  setExistingFiles: Setter<SlackFile[]>;
}) {
  const { pendingFiles, props } = deps;
  const [dismissed, setDismissed] = createSignal<ReadonlySet<string>>(new Set());

  const linkPreviews = createLinkPreviews({
    blocks: deps.editorBlocks,
    channelId: () => props.channelId,
    dismissed,
    enabled: () => !props.editing,
    onDismiss: (urls) => setDismissed((known) => new Set([...known, ...urls])),
  });

  const draftBody = createMemo<DraftBody>(() => ({
    blocks: deps.draftBlocks(),
    files: [...deps.existingFiles(), ...pendingFiles.saved()],
    unfurl: linkPreviews.shown(),
  }));

  const loadIntoEditor = (body: DraftBody) => {
    const target = deps.getEditor();
    if (!target) return;
    untrack(() => {
      loadRichTextIntoEditor(target, body.blocks, deps.resolveMention);
      const uploaded = new Set(pendingFiles.saved().map((file) => file.id));
      deps.setExistingFiles(body.files.filter((file) => !uploaded.has(file.id)));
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
        hasFiles: () => pendingFiles.files().length > 0 || deps.existingFiles().length > 0,
        loadIntoEditor,
        ready: deps.editorReady,
        restoreFiles: pendingFiles.add,
        threadTs: () => props.threadTs,
      });

  const clearDraftAfterSend = (postedDraftId: string | undefined, sharedFiles: boolean) => {
    setDismissed(new Set<string>());
    return (
      draftState?.clearAfterSend(pendingFiles, postedDraftId, sharedFiles) ?? Promise.resolve()
    );
  };

  return { clearDraftAfterSend, draftState, linkPreviews };
}
