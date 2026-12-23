import { isChannelId } from "@slock/slack";
import type { ChannelId, Huddle, UserId } from "@slock/types";
import { createStore } from "solid-js";

export function createRooms() {
  const [byChannel, setByChannel] = createStore<Record<ChannelId, Huddle>>({});
  const endedIds = new Set<string>();
  const seenIds = new Set<string>();

  function update(channelId: ChannelId, huddle: Huddle) {
    seenIds.add(huddle.id);
    if (huddle.ended) endedIds.add(huddle.id);
    // Slack creates the room before anyone is connected, so an empty room isn't a huddle yet
    const gone = endedIds.has(huddle.id) || huddle.participantIds.length === 0;
    setByChannel((draft) => {
      if (!gone) draft[channelId] = huddle;
      else if (draft[channelId]?.id === huddle.id) delete draft[channelId];
    });
  }

  return {
    channelOf: (userId: UserId): ChannelId | undefined =>
      liveChannels(byChannel).find((id) => byChannel[id]?.participantIds.includes(userId)),
    channels: () => liveChannels(byChannel),
    in: (channelId: ChannelId): Huddle | undefined => byChannel[channelId],
    isKnown: (huddle: Huddle) => seenIds.has(huddle.id),
    update,
  };
}

const liveChannels = (byChannel: Record<ChannelId, Huddle>) =>
  Object.keys(byChannel).filter(isChannelId);

export type Rooms = ReturnType<typeof createRooms>;
