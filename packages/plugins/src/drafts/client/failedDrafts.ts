import type { PostedDraft } from "@slock/plugins/slack/client/api";
import type { Block, ChannelId, SlackFile, Ts } from "@slock/types";
import {
  type DraftStore,
  draftCacheKey,
  isBlank,
  localDraftId,
  type StoredDraft,
} from "./draftStore";

export type FailedFiles = { attached: File[]; saved: SlackFile[] };

type FailedMessage = {
  blocks: Block[];
  channelId: ChannelId;
  draft: PostedDraft | undefined;
  files: FailedFiles;
  threadTs: Ts | undefined;
  unfurl: string[];
};

type TakeDraft = (draftKey: string, entry: StoredDraft) => boolean;

export type FailedDrafts = ReturnType<typeof createFailedDrafts>;

export function createFailedDrafts(store: DraftStore) {
  const composers = new Set<TakeDraft>();
  const heldFiles = new Map<string, File[]>();

  const push = (key: string, id: string) =>
    store.enqueue(key, async () => {
      const entry = store.drafts[key]?.find((e) => e.id === id && e.unsynced);
      if (entry && !isBlank(entry)) await store.save({ ...entry });
    });

  return {
    attach(take: TakeDraft) {
      composers.add(take);
      return () => void composers.delete(take);
    },
    keep({ blocks, channelId, draft, files, threadTs, unfurl }: FailedMessage): boolean {
      const clientMsgId = draft?.clientMsgId ?? crypto.randomUUID();
      const id = draft?.id ?? localDraftId(clientMsgId);
      const entry = { blocks, channelId, clientMsgId, files: files.saved, id, threadTs, unfurl };
      const key = draftCacheKey(channelId, threadTs);
      if (files.attached.length) heldFiles.set(clientMsgId, files.attached);
      store.revive({ ...entry, failed: true, unsynced: true });
      const returned = [...composers].some((take) => take(key, entry));
      void push(key, id);
      return returned;
    },
    retry() {
      for (const [key, list] of Object.entries(store.drafts)) {
        for (const entry of list) if (entry.unsynced) void push(key, entry.id);
      }
    },
    takeFiles(clientMsgId: string | undefined) {
      const files = clientMsgId ? heldFiles.get(clientMsgId) : undefined;
      if (clientMsgId) heldFiles.delete(clientMsgId);
      return files;
    },
  };
}
