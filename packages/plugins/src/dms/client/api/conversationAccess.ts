import { service } from "@slock/core/solid";
import type { ChannelId } from "@slock/types";

const channels = service("channels");
const dms = service("dms");

export function conversationAccess(id: ChannelId) {
  if (dms.dmById(id)) return { known: true, locked: true, openable: true };
  const channel = channels.channelById(id);
  if (!channel) return { known: false, locked: true, openable: false };
  return {
    known: true,
    locked: channel.private,
    openable: !channel.private || channels.isChannelMember(id),
  };
}
