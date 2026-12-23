import { ifPresent, mapFile, parseChannelId, parseTs } from "@slock/slack";
import type { DraftEntry, RawDraftEntry } from "@slock/types";

export function mapDraft(raw: RawDraftEntry): DraftEntry {
  return {
    blocks: raw.blocks,
    channelId: parseChannelId(raw.channelId),
    clientMsgId: raw.clientMsgId,
    files: raw.files.map(mapFile),
    id: raw.id,
    lastUpdatedTs: ifPresent(parseTs, raw.lastUpdatedTs),
    threadTs: ifPresent(parseTs, raw.threadTs),
    unfurl: raw.unfurl,
  };
}
