import type { ChannelId, SavedItem, SavedMessage, Ts } from "@slock/types";

export const laterKey = (channelId: ChannelId, ts: Ts) => `${channelId}:${ts}`;

export const isSavedMessage = (item: SavedItem): item is SavedMessage => "channelId" in item;

export const matchesSaved = (channelId: ChannelId, ts: Ts) => (item: SavedItem) =>
  isSavedMessage(item) && item.channelId === channelId && item.ts === ts;

export type SavedTarget = { channelId: ChannelId; ts: Ts } | { id: string };

export const matchesTarget = (target: SavedTarget) =>
  "id" in target
    ? (item: SavedItem) => !isSavedMessage(item) && item.id === target.id
    : matchesSaved(target.channelId, target.ts);
