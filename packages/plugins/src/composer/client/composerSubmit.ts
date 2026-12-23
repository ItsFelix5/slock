import { errorMessage } from "@slock/core";
import { getHost, service } from "@slock/core/solid";
import type { Services } from "@slock/core/types";
import { encodeReplyLink, withReplyLink } from "@slock/plugins/message-links/client/api/replyLink";
import type { PostedDraft } from "@slock/plugins/slack/client/api";
import { SLASH_COMMAND_RE } from "@slock/plugins/slash-commands/client/api";
import { broadcastRangeOf } from "@slock/slack";
import { blockPreviewText } from "@slock/slack/client";
import type { ChannelId, SlackFile, Ts } from "@slock/types";
import type { ComposerProps } from "./composerTypes";
import { runAfterSend } from "./lib/afterSend";
import { uploadAll, uploadForSend } from "./lib/attachUpload";
import { type DeltaOp, mrkdwnText } from "./lib/deltaLines";
import { resolveInlineImages, splitInline, withoutPendingImages } from "./lib/inlineImages";
import type { createPendingFileState } from "./lib/pendingFiles";
import { buildRichTextBlocks } from "./lib/richTextBuild";
import { submitComposerPayload } from "./lib/submission";

const feedback = service("feedback");

const messagesStore = service("messages");

const slashCommands = service("slash-commands");

interface SubmitEditor<Contents extends { ops: DeltaOp[] }> {
  getContents(): Contents;
  setText(text: string): unknown;
}

export function createComposerSubmitHandler<Contents extends { ops: DeltaOp[] }>(deps: {
  channelId: () => ChannelId | undefined;
  clearDraftAfterSend: (postedDraftId: string | undefined, sharedFiles: boolean) => Promise<void>;
  draft: () => PostedDraft | undefined;
  editing: () => ComposerProps["editing"];
  existingFiles: () => SlackFile[];
  feedbackKey: () => string;
  getQuill: () => SubmitEditor<Contents> | undefined;
  keepFailed: Services["drafts"]["keepFailed"];
  linkPreviews: {
    urlsToSend: () => Promise<string[]>;
  };
  onSent: () => void;
  pendingFiles: ReturnType<typeof createPendingFileState>;
  removedAttachmentIds: () => number[];
  replyTo: () => ComposerProps["replyTo"];
  sending: () => boolean;
  setExistingFiles: (files: SlackFile[]) => void;
  setSending: (sending: boolean) => void;
  threadTs: () => Ts | undefined;
}) {
  let submitting = false;

  async function handleSubmit() {
    if (!deps.channelId()) return;
    const quill = deps.getQuill();
    if (!quill) return;
    const rawText = mrkdwnText(quill.getContents().ops);
    const text = rawText.trim();
    const hasFiles = deps.pendingFiles.files().length > 0 || deps.existingFiles().length > 0;
    const editing = deps.editing();
    if (!(text || hasFiles || editing)) return;
    if (editing) {
      if (deps.sending()) return;
      const built = buildRichTextBlocks(quill.getContents().ops);
      const { attached: newFiles } = splitInline(built, deps.pendingFiles.files());
      if (editing.newFilesError && newFiles.length > 0) {
        feedback.flash(deps.feedbackKey(), editing.newFilesError, "error");
        return;
      }
      deps.setSending(true);
      try {
        const blocks = await resolveInlineImages(built, deps.pendingFiles.files());
        const existing = deps.existingFiles();
        const uploaded = await uploadAll(newFiles);
        const fileIds = [...existing, ...uploaded].map((f) => f.id);
        await editing.onSave(
          blockPreviewText(blocks) || text,
          blocks,
          fileIds,
          deps.removedAttachmentIds(),
        );
      } catch (err) {
        feedback.flash(deps.feedbackKey(), errorMessage(err, "Failed to save message."), "error");
      } finally {
        deps.setSending(false);
      }
      return;
    }
    if (submitting) return;
    submitting = true;
    try {
      await send(quill, rawText, text);
    } finally {
      submitting = false;
    }
  }

  async function send(quill: SubmitEditor<Contents>, rawText: string, text: string) {
    const channelId = deps.channelId();
    if (!channelId) return;
    const threadTs = deps.threadTs();
    const isSlashAttempt = SLASH_COMMAND_RE.test(rawText);
    const replyTo = deps.replyTo();
    const pendingFiles = deps.pendingFiles.files();
    const savedFiles = deps.existingFiles();
    const builtBlocks =
      (isSlashAttempt && pendingFiles.length + savedFiles.length === 0) || !text
        ? undefined
        : buildRichTextBlocks(quill.getContents().ops);
    const isBroadcast = !!broadcastRangeOf({ blocks: builtBlocks, text });
    const typedBlocks =
      isBroadcast && builtBlocks ? withoutPendingImages(builtBlocks) : builtBlocks;
    const { attached: filesToSend, inline } = splitInline(typedBlocks ?? [], pendingFiles);
    const hasFiles = filesToSend.length + savedFiles.length > 0;
    const fallbackText = typedBlocks ? blockPreviewText(typedBlocks) || text : text;
    const outgoing =
      replyTo && !isSlashAttempt ? encodeReplyLink(replyTo.permalink) + fallbackText : fallbackText;
    if (isBroadcast && savedFiles.length > 0) {
      feedback.flash(
        deps.feedbackKey(),
        "@channel can't reuse saved files. Attach them again.",
        "error",
      );
      return;
    }
    let resolved = typedBlocks;
    if (typedBlocks && inline.length > 0) {
      try {
        resolved = await resolveInlineImages(typedBlocks, inline);
      } catch (err) {
        feedback.flash(deps.feedbackKey(), errorMessage(err, "Failed to upload image."), "error");
        return;
      }
    }
    const blocks = resolved && replyTo ? withReplyLink(resolved, replyTo.permalink) : resolved;
    for (const beforeSend of getHost().items("composer.beforeSend")) {
      const veto = await beforeSend({ blocks, channelId, files: filesToSend, text, threadTs });
      if (veto) {
        feedback.flash(deps.feedbackKey(), veto.cancel, "error");
        return;
      }
    }
    const previewUrls = await deps.linkPreviews.urlsToSend();
    const unfurl = replyTo ? [...previewUrls, replyTo.permalink] : previewUrls;
    const postsDraft = !((isSlashAttempt && !hasFiles) || isBroadcast);
    const draft = postsDraft ? deps.draft() : undefined;
    const submittedContents = quill.getContents();
    await submitComposerPayload({
      blocks,
      hasFiles,
      isSlashAttempt,
      onError: (err) => {
        const returned = deps.keepFailed({
          blocks: withoutPendingImages(buildRichTextBlocks(submittedContents.ops)),
          channelId,
          draft,
          files: { attached: pendingFiles, saved: savedFiles },
          threadTs,
          unfurl,
        });
        if (returned) replyTo?.onRestore();
        const reason = errorMessage(err, "Failed to send message.");
        const shown = returned ? reason : `Saved to drafts: ${reason}`;
        feedback.flash(deps.feedbackKey(), shown, "error");
      },
      onSuccess: () => {
        quill.setText("\n");
        deps.setExistingFiles([]);
        void deps.clearDraftAfterSend(draft?.id, hasFiles && !isBroadcast);
        deps.onSent();
      },
      runCommand: () => slashCommands.handleSlashCommand(channelId, threadTs, text),
      sendMessage: async () => {
        const ts = await messagesStore.sendMessage(
          channelId,
          outgoing,
          unfurl,
          threadTs,
          blocks,
          draft,
        );
        if (ts)
          runAfterSend(getHost().items("composer.afterSend"), { channelId, text, threadTs, ts });
      },
      uploadFiles: () =>
        messagesStore.sendFiles(
          channelId,
          filesToSend,
          savedFiles,
          uploadForSend,
          threadTs,
          outgoing,
          blocks,
          unfurl,
          draft,
        ),
    });
  }

  return handleSubmit;
}
