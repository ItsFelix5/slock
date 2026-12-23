import { service } from "@slock/core/solid";
import { defineQuery } from "@slock/plugins/query/client/api";
import type { ChannelId, UserId } from "@slock/types";
import { createMemo } from "solid-js";
import { type ChannelCounts, PEOPLE_LIMIT } from "../contract";
import { type ChannelPeople, fetchChannelCounts, fetchPeople } from "./requests";
import { watchPresence } from "./watchPresence";

const usersStore = service("users");

const channelCounts = defineQuery<ChannelId, ChannelCounts | null>({
  load: (id, { signal }) => fetchChannelCounts(id, signal),
  maxAgeMs: 5 * 60_000,
  name: "channelCounts",
});

const peopleLists = defineQuery<ChannelId, ChannelPeople>({
  load: (id, { signal }) => fetchPeople(id, signal),
  maxAgeMs: 10 * 60_000,
  name: "channelPeople",
});

export function refreshHeadcount(channelId: ChannelId) {
  channelCounts.invalidate(channelId);
  // A sample of a big channel barely moves, and listing it again takes several requests.
  if (peopleLists.read(channelId)?.complete) peopleLists.invalidate(channelId);
}

export function forgetPerson(channelId: ChannelId, userId: UserId) {
  peopleLists.modify(channelId, (list) => ({
    ...list,
    ids: list.ids.filter((id) => id !== userId),
  }));
}

export function createHeadcount(
  channelId: () => ChannelId | undefined,
  { exactOnly = false, listed = (): boolean => true } = {},
) {
  const counted = channelCounts.state(channelId);
  const counts = () => counted().data ?? undefined;
  const list = peopleLists.state(() => {
    if (!listed()) return;
    if (!exactOnly) return channelId();
    const people = counts()?.people;
    return people !== undefined && people <= PEOPLE_LIMIT ? channelId() : undefined;
  });
  watchPresence(createMemo(() => list().data?.ids));

  const sampled = createMemo(() => {
    const sample = list().data;
    if (!sample) return;
    const seen = sample.ids.map((id) => ({ id, presence: usersStore.knownPresence(id) }));
    if (seen.length && !seen.some((person) => person.presence)) return;
    return {
      active: seen.filter((person) => person.presence === "active").map((person) => person.id),
      complete: sample.complete,
      exact: sample.complete && seen.every((person) => person.presence),
      size: seen.length,
    };
  });
  const online = () => {
    const sample = sampled();
    if (!sample) return;
    if (sample.complete) return sample.active.length;
    const total = counts()?.people;
    if (total === undefined) return;
    return `~${Math.round((total * sample.active.length) / sample.size)}`;
  };
  // One unanswered newcomer must not blank a number already on screen.
  const lastExact = createMemo((previous: { count: number; id: ChannelId } | undefined) => {
    const id = channelId();
    const sample = sampled();
    if (id && sample?.exact) return { count: sample.active.length, id };
    return previous?.id === id ? previous : undefined;
  });
  const exactOnline = () => lastExact()?.count;

  return { counts, exactOnline, online, onlineIds: () => sampled()?.active };
}
