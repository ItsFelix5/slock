import { service } from "@slock/core/solid";
import type { PostedDraft } from "@slock/plugins/slack/client/api";
import { broadcastRangeOf } from "@slock/slack";
import type { Block, ChannelId, Message, PendingFile, SlackFile, Ts, User } from "@slock/types";
import { reconcile } from "solid-js";
import { dedupeMessages } from "../api/messageMerge";
import type { MessageLocation } from "../lib/messageLocations";
import { tsFromMs } from "../lib/tsTime";
import {
  postBroadcastMessage,
  postMessage,
  shareFiles,
  uploadBroadcastFiles,
} from "../requests/send";

const env = service("env");

function optimisticMessage(me: User | undefined, now: number, fields: Partial<Message>): Message {
  return {
    day: "Today",
    id: `pending-${now}`,
    kind: "normal",
    pending: true,
    text: "",
    ts: tsFromMs(now),
    userId: me?.id,
    ...fields,
  };
}

export function createMessageSending(deps: {
  currentUser: () => User | undefined;
  editList: (location: MessageLocation, edit: (list: Message[]) => void) => void;
  patchMessage: (channelId: ChannelId, ts: Ts, patch: Partial<Message>) => void;
  removeMessage: (location: MessageLocation, ts: Ts) => void;
}) {
  let lastOptimisticMs = 0;
  const nextOptimisticMs = () => {
    lastOptimisticMs = Math.max(env.now(), lastOptimisticMs + 1);
    return lastOptimisticMs;
  };

  function appendOptimistic(channelId: ChannelId, threadTs: Ts | undefined, message: Message) {
    const location: MessageLocation = threadTs
      ? { key: threadTs, store: "thread" }
      : { key: channelId, store: "channel" };
    deps.editList(location, (list) => {
      list.push(message);
    });
    return location;
  }

  async function sendMessage(
    channelId: ChannelId,
    text: string,
    unfurl: string[],
    threadTs?: Ts,
    blocks?: Block[],
    draft?: PostedDraft,
  ): Promise<Ts | undefined> {
    const trimmed = text.trim();
    if (!(trimmed || blocks)) return;
    const optimistic = optimisticMessage(deps.currentUser(), nextOptimisticMs(), {
      blocks,
      text: trimmed,
      threadTs,
    });
    const location = appendOptimistic(channelId, threadTs, optimistic);
    try {
      if (broadcastRangeOf({ blocks, text: trimmed })) {
        await postBroadcastMessage(channelId, trimmed, unfurl, threadTs, blocks);
        deps.removeMessage(location, optimistic.ts);
        return;
      }
      const res = await postMessage(channelId, trimmed, unfurl, threadTs, blocks, draft);
      const confirmedTs = res.ts;
      deps.editList(location, (list) => {
        const confirmed = dedupeMessages(
          list.map((m) => (m.id === optimistic.id ? { ...m, pending: false, ts: confirmedTs } : m)),
        );
        reconcile(confirmed, "id")(list);
      });
      return confirmedTs;
    } catch (err) {
      console.error("Failed to send message", err);
      deps.removeMessage(location, optimistic.ts);
      throw err;
    }
  }

  async function sendFiles(
    channelId: ChannelId,
    files: File[],
    saved: SlackFile[],
    upload: (file: File, onProgress: (fraction: number) => void) => Promise<SlackFile>,
    threadTs?: Ts,
    comment?: string,
    blocks?: Block[],
    unfurl: string[] = [],
    draft?: PostedDraft,
  ) {
    const pendingFiles: PendingFile[] = files.map((file, i) => ({
      id: `pending-file-${env.now()}-${i}`,
      isImage: file.type.startsWith("image/"),
      name: file.name,
      previewUrl: file.type.startsWith("image/") ? URL.createObjectURL(file) : undefined,
      progress: 0,
      size: file.size,
    }));
    const optimistic = optimisticMessage(deps.currentUser(), nextOptimisticMs(), {
      pendingFiles,
      text: comment?.trim() ?? "",
      threadTs,
    });
    const location = appendOptimistic(channelId, threadTs, optimistic);
    const revokePreviews = () => {
      for (const pf of pendingFiles) if (pf.previewUrl) URL.revokeObjectURL(pf.previewUrl);
    };
    try {
      let currentFiles = pendingFiles;
      const onProgress = (fileIndex: number, fraction: number) => {
        currentFiles = currentFiles.map((pf, i) =>
          i === fileIndex ? { ...pf, progress: fraction } : pf,
        );
        deps.patchMessage(channelId, optimistic.ts, { pendingFiles: currentFiles });
      };
      const trimmed = comment?.trim() ?? "";
      if (broadcastRangeOf({ blocks, text: trimmed })) {
        const uploadId = await uploadBroadcastFiles(channelId, files, onProgress);
        await postBroadcastMessage(channelId, trimmed, unfurl, threadTs, blocks, uploadId);
        deps.removeMessage(location, optimistic.ts);
      } else {
        const uploaded: SlackFile[] = [];
        for (const [i, file] of files.entries()) {
          uploaded.push(await upload(file, (fraction) => onProgress(i, fraction)));
        }
        await shareFiles(
          channelId,
          [...saved, ...uploaded].map((file) => file.id),
          { blocks, draft, threadTs, unfurl },
        );
        deps.patchMessage(channelId, optimistic.ts, { pending: false });
      }
      revokePreviews();
    } catch (err) {
      console.error("Failed to upload files", err);
      revokePreviews();
      deps.removeMessage(location, optimistic.ts);
      throw err;
    }
  }

  return { sendFiles, sendMessage };
}
