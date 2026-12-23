import { defineMutation, defineQuery } from "@slock/plugins/query/client/api";
import { ResourceCleared } from "@slock/resource";
import { compareTs, isSlackError } from "@slock/slack";
import { blockPreviewText } from "@slock/slack/client";
import type { Block, ChannelId, DraftBody, DraftEntry, Ts } from "@slock/types";
import { createStore } from "solid-js";
import { deleteDraft, fetchDrafts, saveDraft } from "./draftApi";

export function draftCacheKey(channelId: ChannelId, threadTs?: Ts): string {
  return threadTs ? `${channelId}:thread:${threadTs}` : channelId;
}

export function isNewerDraft(candidate: DraftEntry, known: DraftEntry): boolean {
  if (!candidate.lastUpdatedTs) return false;
  return !known.lastUpdatedTs || compareTs(candidate.lastUpdatedTs, known.lastUpdatedTs) === 1;
}

export type StoredDraft = DraftEntry & { failed?: boolean; unsynced?: boolean };

const LOCAL_PREFIX = "local:";
export const localDraftId = (clientMsgId: string) => `${LOCAL_PREFIX}${clientMsgId}`;
export const isLocalDraft = (id: string) => id.startsWith(LOCAL_PREFIX);

export const isBlank = ({ blocks, files }: DraftBody) =>
  !(files.length || blockPreviewText(blocks).trim());

export const bodyOf = ({ blocks, files, unfurl }: DraftBody): DraftBody => ({
  blocks,
  files,
  unfurl,
});

export const emptyBody: DraftBody = { blocks: [], files: [], unfurl: [] };

const withoutBlockIds = (key: string, value: unknown) => (key === "block_id" ? undefined : value);

const fileIds = (files: DraftBody["files"]) => files.map((file) => file.id);

const contentOf = ({ blocks, files, unfurl }: DraftBody) =>
  JSON.stringify([blocks, fileIds(files), unfurl], withoutBlockIds);

export const isUntouchedFailure = (entry: StoredDraft | undefined, body: DraftBody) =>
  !!entry?.failed &&
  JSON.stringify([entry.blocks, fileIds(entry.files), entry.unfurl]) ===
    JSON.stringify([body.blocks, fileIds(body.files), body.unfurl]);

function carryMarks(entry: StoredDraft, previous: StoredDraft | undefined): StoredDraft {
  if (!previous) return entry;
  const failed = isUntouchedFailure(previous, entry);
  const unsynced = previous.unsynced && !entry.lastUpdatedTs;
  return { ...entry, ...(failed ? { failed } : {}), ...(unsynced ? { unsynced } : {}) };
}

export type DraftStore = ReturnType<typeof createDraftStore>;

export function createDraftStore() {
  const [drafts, setDrafts] = createStore<Record<string, StoredDraft[]>>({});
  const touchedKeys = new Set<string>();
  const lastKnownTs = new Map<string, Ts>();
  const syncedContent = new Map<string, string>();
  const removedIds = new Set<string>();
  const unsaved = new Map<string, DraftBody>();

  const serverList = defineQuery<null, DraftEntry[]>({
    gcMs: Number.POSITIVE_INFINITY,
    load: async (_, { signal }) => {
      const entries = await fetchDrafts(signal);
      for (const draft of entries) {
        if (!touchedKeys.has(draftCacheKey(draft.channelId, draft.threadTs))) upsert(draft);
      }
      return entries;
    },
    name: "drafts",
    retry: { retries: 0 },
    revalidates: false,
  });

  const writes = defineMutation<{ key: string; task: () => Promise<void> }>({
    key: ({ key }) => key,
    mode: "queue",
    onError: (error) => console.error("Failed to write draft", error),
    run: ({ task }) => task(),
  });

  function write(entry: DraftEntry, onlyIfNewer: boolean): boolean {
    const key = draftCacheKey(entry.channelId, entry.threadTs);
    let applied = false;
    setDrafts((all) => {
      all[key] ??= [];
      const list = all[key] ?? [];
      const index = list.findIndex((e) => e.id === entry.id);
      const known = list[index];
      if (known && onlyIfNewer && !isNewerDraft(entry, known)) return;
      const previous = known ?? list.find((e) => e.id === localDraftId(entry.clientMsgId));
      const next = carryMarks(entry, previous);
      if (index === -1) list.push(next);
      else list[index] = next;
      applied = true;
    });
    if (applied && entry.lastUpdatedTs) {
      lastKnownTs.set(entry.id, entry.lastUpdatedTs);
      syncedContent.set(entry.id, contentOf(entry));
    }
    return applied;
  }

  const upsert = (entry: DraftEntry) => void write(entry, false);

  function remove(key: string, id: string) {
    removedIds.add(id);
    syncedContent.delete(id);
    setDrafts((all) => {
      const next = all[key]?.filter((e) => e.id !== id);
      if (next?.length) all[key] = next;
      else delete all[key];
    });
  }

  function applyRemote(draft: DraftEntry) {
    if (serverList.read(null) && !removedIds.has(draft.id)) write(draft, true);
  }

  function removeRemote(id: string) {
    removedIds.add(id);
    syncedContent.delete(id);
    setDrafts((all) => {
      for (const [key, list] of Object.entries(all)) {
        const next = list.filter((e) => e.id !== id);
        if (next.length === list.length) continue;
        if (next.length) all[key] = next;
        else delete all[key];
      }
    });
  }

  async function enqueue(key: string, task: () => Promise<void>): Promise<void> {
    await writes.run({ key, task });
  }

  function serverId(id: string): string | undefined {
    if (!isLocalDraft(id)) return id;
    return Object.values(drafts)
      .flat()
      .find((e) => !isLocalDraft(e.id) && localDraftId(e.clientMsgId) === id)?.id;
  }

  async function save(draft: Omit<DraftEntry, "id" | "lastUpdatedTs"> & { id?: string }) {
    const { channelId, clientMsgId, threadTs } = draft;
    const key = draftCacheKey(channelId, threadTs);
    const draftId = draft.id === undefined ? undefined : serverId(draft.id);
    const knownTs = drafts[key]?.find((e) => e.id === draftId)?.lastUpdatedTs;
    const result =
      draftId !== undefined && syncedContent.get(draftId) === contentOf(draft)
        ? { id: draftId, lastUpdatedTs: lastKnownTs.get(draftId) }
        : await saveDraft(channelId, threadTs, draft, draftId, clientMsgId, knownTs);
    upsert({ ...bodyOf(draft), channelId, clientMsgId, threadTs, ...result });
    remove(key, localDraftId(clientMsgId));
    return result.id;
  }

  async function deleteNow(key: string, id: string, keepFiles = false) {
    touchedKeys.add(key);
    const saved = serverId(id);
    if (saved) await deleteDraft(saved, lastKnownTs.get(saved), keepFiles);
    remove(key, id);
    if (saved) remove(key, saved);
  }

  function revive(entry: StoredDraft) {
    touchedKeys.add(draftCacheKey(entry.channelId, entry.threadTs));
    removedIds.delete(entry.id);
    upsert(entry);
  }

  function draftsForChannel(channelId: ChannelId): (StoredDraft & { key: string })[] {
    return Object.entries(drafts).flatMap(([key, list]) =>
      list.filter((e) => e.channelId === channelId).map((entry) => ({ ...entry, key })),
    );
  }

  function hydrate(): Promise<boolean> {
    return serverList.ensure(null).then(
      () => true,
      (error: unknown) => {
        if (!(isSlackError(error) || error instanceof ResourceCleared))
          console.error("Failed to load drafts", error);
        return false;
      },
    );
  }

  function ready(): boolean {
    const { failures, status } = serverList.entry(null);
    return status === "ready" || failures > 0;
  }

  async function seed(channelId: ChannelId, threadTs: Ts | undefined, text: string) {
    if (!text.trim()) return false;
    touchedKeys.add(draftCacheKey(channelId, threadTs));
    if (!(await hydrate())) return false;
    const clientMsgId = crypto.randomUUID();
    const blocks: Block[] = [
      {
        elements: [{ elements: [{ text, type: "text" }], type: "rich_text_section" }],
        type: "rich_text",
      },
    ];
    await save({ blocks, channelId, clientMsgId, files: [], threadTs, unfurl: [] });
    return true;
  }

  return {
    applyRemote,
    deleteEntry: (key: string, id: string) => enqueue(key, () => deleteNow(key, id)),
    deleteNow,
    drafts,
    draftsForChannel,
    enqueue,
    hydrate,
    ready,
    remove,
    removeRemote,
    revive,
    save,
    seed,
    settled: (key: string) => (writes.pending(key) ? enqueue(key, async () => {}) : undefined),
    touch: (key: string) => touchedKeys.add(key),
    unsaved,
    upsert,
  };
}
