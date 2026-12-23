import { service } from "@slock/core/solid";
import type { ChannelId } from "@slock/types";

const env = service("env");

export function createChannelActivityBatcher(
  patchChannel: (id: ChannelId, patch: { lastActivity: number }) => void,
) {
  const pending = new Set<ChannelId>();
  const flush = () => {
    const at = env.now();
    for (const id of pending) patchChannel(id, { lastActivity: at });
    pending.clear();
  };
  return (channelId: ChannelId) => {
    if (pending.size === 0) requestAnimationFrame(flush);
    pending.add(channelId);
  };
}
