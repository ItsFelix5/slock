import type { Env } from "@slock/core";
import { type ComposerDraftOptions, createComposerDraftState } from "./composerDrafts";
import type { DraftStore } from "./draftStore";
import { createFailedDrafts } from "./failedDrafts";

export function createDraftsService(store: DraftStore, env: Env) {
  const failed = createFailedDrafts(store);
  return {
    createComposerState: (opts: ComposerDraftOptions) =>
      createComposerDraftState(store, failed, env, opts),
    deleteEntry: store.deleteEntry,
    draftsForChannel: store.draftsForChannel,
    keepFailed: failed.keep,
    retryUnsynced: failed.retry,
    seedDraft: store.seed,
  };
}
