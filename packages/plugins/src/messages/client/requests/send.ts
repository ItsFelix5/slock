import { defined } from "@slock/core";
import { uploadReserved } from "@slock/plugins/slack/client/api/content";
import type { PostedDraft } from "@slock/plugins/slack/client/api/messages";
import { parseTs, replyError } from "@slock/slack";
import { apiDelete, apiPatch, apiPost } from "@slock/slack/client";
import type { ChannelId, FileId, Ts } from "@slock/types";

export async function postMessage(
  channelId: ChannelId,
  text: string,
  unfurl: string[],
  threadTs?: Ts,
  blocks?: unknown,
  draft?: PostedDraft,
) {
  const body: Record<string, unknown> = { text, unfurl };
  if (threadTs) body.threadTs = threadTs;
  if (blocks) body.blocks = blocks;
  if (draft) body.draft = draft;
  const data = await apiPost<{ ts: string }>(`/api/channels/${channelId}/messages`, body);
  if (!data.ok) throw replyError(data, "chat.postMessage failed");
  return { ts: parseTs(data.ts) };
}

export async function shareFiles(
  channelId: ChannelId,
  fileIds: FileId[],
  message: { blocks?: unknown; draft?: PostedDraft; threadTs?: Ts; unfurl: string[] },
) {
  const data = await apiPost(`/api/channels/${channelId}/files`, { fileIds, ...message });
  if (!data.ok) throw replyError(data, "files.share failed");
}

function broadcastError(data: { error?: string }) {
  return new Error(
    (data.error && BROADCAST_ERROR_MESSAGES[data.error]) ?? data.error ?? "chat.postMessage failed",
  );
}

export async function uploadBroadcastFiles(
  channelId: ChannelId,
  files: File[],
  onProgress: (fileIndex: number, fraction: number) => void,
) {
  const data = await apiPost<{ uploadId: string; files: { upload_url: string }[] }>(
    `/api/channels/${channelId}/messages/broadcast/uploads`,
    { files: files.map((file) => ({ filename: file.name, length: file.size })) },
  );
  if (!data.ok) throw broadcastError(data);
  for (const [i, file] of files.entries()) {
    await uploadReserved(file, defined(data.files[i]).upload_url, (fraction) =>
      onProgress(i, fraction),
    );
  }
  return data.uploadId;
}

export async function postBroadcastMessage(
  channelId: ChannelId,
  text: string,
  unfurl: string[],
  threadTs?: Ts,
  blocks?: unknown,
  uploadId?: string,
) {
  const body: Record<string, unknown> = { text, unfurl };
  if (threadTs) body.threadTs = threadTs;
  if (blocks) body.blocks = blocks;
  if (uploadId) body.uploadId = uploadId;
  const data = await apiPost(`/api/channels/${channelId}/messages/broadcast`, body);
  if (!data.ok) throw broadcastError(data);
}

export async function editMessage(
  channelId: ChannelId,
  ts: Ts,
  text: string,
  blocks?: unknown,
  relayed?: boolean,
  fileIds?: FileId[],
) {
  const body: Record<string, unknown> = { text };
  if (blocks) body.blocks = blocks;
  if (fileIds) body.fileIds = fileIds;
  if (relayed) body.relayed = true;
  const data = await apiPatch(`/api/channels/${channelId}/messages/${ts}`, body);
  if (!data.ok) throw replyError(data, "chat.update failed");
  return data;
}

export async function broadcastReply(channelId: ChannelId, ts: Ts, relayed?: boolean) {
  const body: Record<string, unknown> = { replyBroadcast: true };
  if (relayed) body.relayed = true;
  const data = await apiPatch(`/api/channels/${channelId}/messages/${ts}`, body);
  if (!data.ok) throw replyError(data, "chat.update failed");
  return data;
}

export async function removeBroadcast(channelId: ChannelId, ts: Ts) {
  const data = await apiDelete(`/api/channels/${channelId}/messages/${ts}`, {
    broadcastOnly: true,
  });
  if (!data.ok) throw replyError(data, "chat.delete failed");
  return data;
}

export async function deleteMessage(channelId: ChannelId, ts: Ts, relayed?: boolean) {
  const data = await apiDelete(
    `/api/channels/${channelId}/messages/${ts}`,
    relayed ? { relayed: true } : undefined,
  );
  if (!data.ok) throw replyError(data, "chat.delete failed");
  return data;
}

export async function deleteAttachment(channelId: ChannelId, ts: Ts, attachmentId: number) {
  const data = await apiDelete(
    `/api/channels/${channelId}/messages/${ts}/attachments/${attachmentId}`,
  );
  if (!data.ok) throw replyError(data, "chat.deleteAttachment failed");
}

const BROADCAST_ERROR_MESSAGES: Record<string, string> = {
  not_a_channel_manager: "Only channel managers can use @channel.",
  relay_files_unavailable: "This server can't send files with @channel.",
  org_user_not_in_team:
    "The broadcast bot's workspace doesn't include you, so @channel can't be relayed.",
};

export async function toggleThreadSubscription(
  channelId: ChannelId,
  threadTs: Ts,
  remove: boolean,
  lastRead: Ts,
) {
  const path = `/api/channels/${channelId}/threads/${threadTs}/subscription`;
  const data = remove ? await apiDelete(path) : await apiPost(path, { lastRead });
  if (!data.ok) throw replyError(data, "subscriptions.thread.add/remove failed");
  return data;
}
