import { slackErrorOf } from "@slock/slack";
import type { Message, SavedItem, Ts } from "@slock/types";
import { createEffect, flush } from "solid-js";
import {
  isSavedMessage,
  matchesSaved,
} from "../../../../packages/plugins/src/later/client/savedItems";
import {
  createLaterSlice,
  type LaterApi,
} from "../../../../packages/plugins/src/later/client/store";
import { inRoot } from "../../../support/core";
import { stamp, uid } from "../../../support/slack";

type Call = [string, ...unknown[]];

export const roots: (() => void)[] = [];

const refused = () => slackErrorOf({ code: "not_allowed", fallback: "" });

export function harness(initial: SavedItem[] = []) {
  const calls: Call[] = [];
  const flashes: string[] = [];
  let failing = false;
  const failingTs = new Set<string>();
  let loadFailing = false;
  let server = initial;
  let fetches = 0;
  const record =
    <A extends unknown[]>(name: string) =>
    (...args: A) => {
      calls.push([name, ...args]);
      const broken = failing || failingTs.has(String(args[1]));
      return broken ? Promise.reject(refused()) : Promise.resolve();
    };
  const api: LaterApi = {
    completeReminder: async (id) => {
      await record("completeReminder")(id);
      server = server.filter((entry) => isSavedMessage(entry) || entry.id !== id);
      return { ok: true };
    },
    fetchMessagesByIds: (entries) =>
      Promise.resolve(
        new Map(entries.map((entry) => [`${entry.channelId}:${entry.ts}`, savedMessage(entry.ts)])),
      ),
    fetchSaved: () => {
      fetches++;
      return loadFailing
        ? Promise.reject(refused())
        : Promise.resolve(server.map((item) => ({ ...item })));
    },
    saveWithReminder: async (channelId, ts, dateDue) => {
      await record("saveWithReminder")(channelId, ts, dateDue);
      server = [...server, { channelId, dateDue, ts }];
      return { ok: true };
    },
    toggleSaved: async (channelId, ts, currentlySaved) => {
      await record("toggleSaved")(channelId, ts, currentlySaved);
      server = currentlySaved
        ? server.filter((entry) => !matchesSaved(channelId, ts)(entry))
        : [...server, { channelId, ts }];
      return { ok: true };
    },
    updateReminder: async (id, dateDue) => {
      await record("updateReminder")(id, dateDue);
      server = server.map((entry) =>
        !isSavedMessage(entry) && entry.id === id ? { ...entry, dateDue } : entry,
      );
      return { ok: true };
    },
    updateSaved: async (channelId, ts, patch) => {
      await record("updateSaved")(channelId, ts, patch);
      server = server.map((entry) =>
        matchesSaved(channelId, ts)(entry)
          ? { ...entry, dateDue: patch.dateDue || undefined }
          : entry,
      );
      return { ok: true };
    },
  };
  const root = inRoot(() => createLaterSlice(api, (_key, message) => flashes.push(message)));
  roots.push(root.dispose);
  const later = root.value;
  return {
    calls,
    fetches: () => fetches,
    fail: (value: boolean) => {
      failing = value;
    },
    failFor: (ts: Ts) => failingTs.add(ts),
    failLoad: (value: boolean) => {
      loadFailing = value;
    },
    flashes,
    later,
    setServer: (items: SavedItem[]) => {
      server = items;
    },
  };
}

export const settle = async () => {
  await new Promise((resolve) => setTimeout(resolve, 5));
  flush();
};

export function observe<T>(read: () => T) {
  const values: T[] = [];
  const root = inRoot(() =>
    createEffect(read, (value) => {
      if (values.at(-1) !== value) values.push(value);
    }),
  );
  roots.push(root.dispose);
  return values;
}

const savedMessage = (ts: string): Message => ({
  day: "",
  id: ts,
  kind: "normal",
  text: ts,
  ts: stamp(ts),
  userId: uid("U1"),
});
