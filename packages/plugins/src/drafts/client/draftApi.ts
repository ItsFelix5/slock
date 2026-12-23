import { ifPresent, parseTs, replyError } from "@slock/slack";
import { apiDelete, apiGet, apiPut } from "@slock/slack/client";
import type { ChannelId, DraftBody, DraftEntry, RawDraftEntry, Ts } from "@slock/types";
import { mapDraft } from "./mapDraft";

export async function fetchDrafts(signal: AbortSignal): Promise<DraftEntry[]> {
  const data = await apiGet<{ drafts?: RawDraftEntry[] }>("/api/drafts", signal);
  if (!data.ok) throw replyError(data, "drafts.list failed");
  return (data.drafts ?? []).map(mapDraft);
}

export async function saveDraft(
  channelId: ChannelId,
  threadTs: Ts | undefined,
  { blocks, files, unfurl }: DraftBody,
  draftId: string | undefined,
  clientMsgId: string,
  lastUpdatedTs?: Ts,
): Promise<{ id: string; lastUpdatedTs?: Ts }> {
  const data = await apiPut<{ id: string; lastUpdatedTs?: string }>(
    "/api/drafts",
    {
      blocks,
      channelId,
      clientMsgId,
      draftId,
      fileIds: files.map((file) => file.id),
      lastUpdatedTs,
      threadTs,
      unfurl,
    },
    { keepalive: true },
  );
  if (!data.ok) throw replyError(data, "drafts.create failed");
  return {
    id: data.id,
    lastUpdatedTs: ifPresent(parseTs, data.lastUpdatedTs),
  };
}

export async function deleteDraft(
  draftId: string,
  lastUpdatedTs: Ts | undefined,
  keepFiles: boolean,
): Promise<void> {
  const data = await apiDelete(
    `/api/drafts/${draftId}`,
    { keepFiles, lastUpdatedTs },
    { keepalive: true },
  );
  if (!data.ok) throw replyError(data, "drafts.delete failed");
}
