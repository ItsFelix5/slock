import type { Message } from "@slock/types";
import { orderMs } from "../api/messageOrder";

export function isUnreadDividerBoundary(
  message: Message,
  prev: Message | undefined,
  anchor: number,
): boolean {
  return orderMs(message) > anchor && (!prev || orderMs(prev) <= anchor);
}

export function findUnreadDividerIndex(messages: Message[], anchor: number | undefined): number {
  if (anchor == null || !Number.isFinite(anchor)) return -1;
  return messages.findIndex((msg, index) =>
    isUnreadDividerBoundary(msg, messages[index - 1], anchor),
  );
}
