import { isUserId } from "@slock/slack";
import type { UserId } from "@slock/types";

const LIMIT = 200;

export function createSenderLog() {
  const senders = new Map<string, UserId>();
  return {
    record(channelId: string, ts: string | undefined, userId: string | undefined) {
      if (!(ts && userId && isUserId(userId))) return;
      senders.set(`${channelId}:${ts}`, userId);
      const [oldest] = senders.keys();
      if (senders.size > LIMIT && oldest) senders.delete(oldest);
    },
    senderOf: (channelId: string, ts: string) => senders.get(`${channelId}:${ts}`),
  };
}
