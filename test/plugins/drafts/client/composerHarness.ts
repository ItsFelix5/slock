import type { Block } from "@slock/types";
import { createMemo, createRoot, createSignal, flush } from "solid-js";
import { createComposerDraftState } from "../../../../packages/plugins/src/drafts/client/composerDrafts";
import { createDraftStore } from "../../../../packages/plugins/src/drafts/client/draftStore";
import { createFailedDrafts } from "../../../../packages/plugins/src/drafts/client/failedDrafts";
import { createFakeEnv } from "../../../support/core";
import { ch, stamp } from "../../../support/slack";

export const blocks = (value: string): Block[] =>
  value
    ? [
        {
          elements: [{ elements: [{ text: value, type: "text" }], type: "rich_text_section" }],
          type: "rich_text",
        },
      ]
    : [];

export const settle = async () => {
  for (let i = 0; i < 30; i++) await Promise.resolve();
};

export function createDraftWorld() {
  const store = createDraftStore();
  return { env: createFakeEnv(), failed: createFailedDrafts(store), store };
}

export function mountComposer(initialKey: string, world = createDraftWorld()) {
  const { env, failed, store } = world;
  const restored: File[][] = [];
  const [key, setKeySignal] = createSignal(initialKey);
  const [current, setCurrentSignal] = createSignal<Block[]>([]);
  const [hasFiles, setHasFiles] = createSignal(false);
  let dispose = () => {};
  const state = createRoot((stop) => {
    dispose = stop;
    const body = createMemo(() => ({ blocks: current(), files: [], unfurl: [] }));
    return createComposerDraftState(store, failed, env, {
      body,
      channelId: () => ch(key().split(":thread:")[0] ?? ""),
      hasFiles,
      loadIntoEditor: (loaded) => setCurrentSignal(loaded.blocks),
      ready: () => true,
      restoreFiles: (files) => {
        restored.push(files);
        setHasFiles(true);
      },
      threadTs: () => {
        const [, ts] = key().split(":thread:");
        return ts ? stamp(ts) : undefined;
      },
    });
  });
  return {
    current,
    dispose: () => dispose(),
    env,
    failed,
    removeFiles: () => {
      setHasFiles(false);
      flush();
    },
    restored,
    setCurrent: (value: Block[]) => {
      setCurrentSignal(value);
      flush();
    },
    setKey: (value: string) => {
      setKeySignal(value);
      flush();
    },
    state,
    store,
  };
}

export async function mountReady(key: string, world = createDraftWorld()) {
  const composer = mountComposer(key, world);
  await composer.store.hydrate();
  await settle();
  flush();
  return composer;
}
