import { assertNever, createDebouncer, type Env } from "@slock/core";
import { service } from "@slock/core/solid";
import { isSlackError } from "@slock/slack";
import type { ChannelId, DraftBody, DraftEntry, Ts } from "@slock/types";
import { createEffect, createSignal, onCleanup, untrack } from "solid-js";
import {
  initialSession,
  reduceSession,
  type SessionEffect,
  type SessionInput,
} from "./draftSession";
import {
  type DraftStore,
  draftCacheKey,
  isBlank,
  isLocalDraft,
  isUntouchedFailure,
} from "./draftStore";
import type { FailedDrafts } from "./failedDrafts";

const SAVE_DELAY_MS = 1000;

const query = service("query");

export type ComposerDraftOptions = {
  channelId: () => ChannelId | undefined;
  threadTs: () => Ts | undefined;
  body: () => DraftBody;
  loadIntoEditor: (body: DraftBody) => void;
  ready: () => boolean;
  hasFiles: () => boolean;
  restoreFiles: (files: File[]) => void;
};

export function createComposerDraftState(
  store: DraftStore,
  failedDrafts: FailedDrafts,
  env: Env,
  opts: ComposerDraftOptions,
) {
  const { drafts, unsaved } = store;
  const [activeDraftId, setActiveDraftId] = createSignal<string | undefined>(undefined);
  const [syncError, setSyncError] = createSignal(false);
  let session = initialSession;
  const autosave = createDebouncer(env, runSave, SAVE_DELAY_MS);
  onCleanup(query.hub.onFlush(autosave.flush));

  const key = () => {
    const channelId = opts.channelId();
    return channelId ? draftCacheKey(channelId, opts.threadTs()) : undefined;
  };

  const earlierSave = untrack(() => {
    const draftKey = key();
    return draftKey ? store.settled(draftKey) : undefined;
  });
  const [caughtUp, setCaughtUp] = createSignal(!earlierSave);
  const catchUp = () => void setCaughtUp(true);
  void earlierSave?.then(catchUp, catchUp);

  function dispatch(input: SessionInput) {
    const step = untrack(() => reduceSession(session, input));
    session = step.state;
    for (const effect of step.effects) run(effect);
  }

  function run(effect: SessionEffect) {
    switch (effect.kind) {
      case "loadIntoEditor":
        return opts.loadIntoEditor(effect.body);
      case "setActiveDraftId":
        return setActiveDraftId(effect.id);
      case "flushPendingSave":
        return autosave.flush();
      case "upsertDraft":
        return store.upsert(effect.entry);
      case "removeDraft":
        return store.remove(effect.draftKey, effect.id);
      case "scheduleSave": {
        const { body, channelId, clientMsgId, generation, id, threadTs } = effect;
        return autosave.schedule(channelId, threadTs, body, id, clientMsgId, generation);
      }
      default:
        return assertNever(effect);
    }
  }

  async function tracked(task: () => Promise<void>) {
    try {
      await task();
      setSyncError(false);
    } catch (error) {
      if (!isSlackError(error)) throw error;
      setSyncError(true);
    }
  }

  function runSave(
    channelId: ChannelId,
    threadTs: Ts | undefined,
    body: DraftBody,
    knownId: string | undefined,
    startCmid: string | undefined,
    generation: number,
  ): Promise<void> {
    const draftKey = draftCacheKey(channelId, threadTs);
    const untouched = untrack(() =>
      isUntouchedFailure(
        drafts[draftKey]?.find((e) => e.id === knownId),
        body,
      ),
    );
    if (untouched) return Promise.resolve();
    store.touch(draftKey);
    unsaved.set(draftKey, body);
    return store.enqueue(draftKey, () =>
      tracked(async () => {
        const startId = knownId ?? drafts[draftKey]?.find((e) => e.clientMsgId === startCmid)?.id;
        if (startId && !(await store.hydrate())) {
          setSyncError(true);
          return;
        }
        if (isBlank(body)) {
          if (startId) {
            await store.deleteNow(draftKey, startId);
            dispatch({
              activeId: activeDraftId(),
              draftKey,
              generation,
              kind: "deleted",
              startId,
              typedEmpty: untrack(() => isBlank(opts.body())),
            });
          }
          return;
        }
        if (generation !== session.generation) return;
        const cmid = startCmid ?? crypto.randomUUID();
        const id = await store.save({
          ...body,
          channelId,
          clientMsgId: cmid,
          id: startId,
          threadTs,
        });
        unsaved.delete(draftKey);
        dispatch({
          activeId: activeDraftId(),
          clientMsgId: cmid,
          currentKey: key(),
          draftKey,
          generation,
          id,
          kind: "saved",
          knownId,
        });
      }),
    );
  }

  function flush(): Promise<void> {
    autosave.cancel();
    const channelId = opts.channelId();
    if (!channelId) return Promise.resolve();
    dispatch({ kind: "claimClientMsgId", mintedId: crypto.randomUUID() });
    return runSave(
      channelId,
      opts.threadTs(),
      opts.body(),
      activeDraftId(),
      session.clientMsgId,
      session.generation,
    );
  }

  createEffect(opts.channelId, (channelId) => {
    if (channelId) void store.hydrate();
  });

  createEffect(
    () => {
      const draftKey = key();
      const body = opts.body();
      return {
        activeDraftId: activeDraftId(),
        body,
        channelId: opts.channelId(),
        draftKey,
        editorReady: opts.ready(),
        empty: isBlank(body),
        entries: draftKey ? (drafts[draftKey] ?? []).map((entry) => ({ ...entry })) : [],
        mintedId: crypto.randomUUID(),
        storeReady: store.ready() && caughtUp(),
        threadTs: opts.threadTs(),
        unsaved: draftKey ? untrack(() => unsaved.get(draftKey)) : undefined,
      };
    },
    (facts) => void dispatch({ facts, kind: "sync" }),
  );

  createEffect(
    () => (opts.ready() ? activeDraftId() : undefined),
    (id) => {
      const files = id ? failedDrafts.takeFiles(session.clientMsgId) : undefined;
      if (files) untrack(() => opts.restoreFiles(files));
    },
  );

  createEffect(opts.hasFiles, (has, had) => {
    if (has || !had) return;
    untrack(() => {
      const draftKey = key();
      const entry = drafts[draftKey ?? ""]?.find((e) => e.id === activeDraftId());
      if (draftKey && entry?.failed && isBlank(entry)) {
        void store.deleteEntry(draftKey, entry.id);
      }
    });
  });

  onCleanup(
    failedDrafts.attach((draftKey, entry) => {
      const free = untrack(() => draftKey === key() && isBlank(opts.body()) && !opts.hasFiles());
      if (free) dispatch({ clientMsgId: entry.clientMsgId, id: entry.id, kind: "switch" });
      return free;
    }),
  );

  onCleanup(() => {
    if (caughtUp()) void flush();
  });

  return {
    activeDraftId,
    current(): { clientMsgId: string; id: string } | undefined {
      const id = activeDraftId();
      const { clientMsgId } = session;
      return id && clientMsgId && !isLocalDraft(id) ? { clientMsgId, id } : undefined;
    },
    failed: () => !!drafts[key() ?? ""]?.some((entry) => entry.failed),
    async clearAfterSend(
      pendingFiles: { clear: (key: string) => void },
      postedDraftId: string | undefined,
      sharedFiles: boolean,
    ) {
      const sentClientMsgId = session.clientMsgId;
      const channelId = opts.channelId();
      if (!channelId) return dispatch({ draftKey: undefined, kind: "sent" });
      const draftKey = draftCacheKey(channelId, opts.threadTs());
      pendingFiles.clear(draftKey);
      autosave.cancel();
      unsaved.delete(draftKey);
      const activeId = activeDraftId();
      if (activeId) store.remove(draftKey, activeId);
      dispatch({ draftKey, kind: "sent" });
      await store.enqueue(draftKey, () =>
        tracked(async () => {
          const ids = new Set(
            (drafts[draftKey] ?? [])
              .filter((e) => e.clientMsgId === sentClientMsgId)
              .map((e) => e.id),
          );
          if (activeId) ids.add(activeId);
          if (postedDraftId) ids.delete(postedDraftId);
          for (const id of ids) await store.deleteNow(draftKey, id, sharedFiles);
        }),
      );
    },
    flushNow: flush,
    retrySync: flush,
    remove(entry: DraftEntry) {
      const draftKey = key();
      if (!draftKey) return Promise.resolve();
      return store.enqueue(draftKey, () => tracked(() => store.deleteNow(draftKey, entry.id)));
    },
    async saveAndStartNew() {
      await flush();
      dispatch({ kind: "startNew" });
    },
    stack(): DraftEntry[] {
      const draftKey = key();
      const id = activeDraftId();
      if (!draftKey) return [];
      return (drafts[draftKey] ?? []).filter((e) => e.id !== id);
    },
    switchTo(entry: DraftEntry) {
      dispatch({ clientMsgId: entry.clientMsgId, id: entry.id, kind: "switch" });
    },
    syncError,
  };
}
