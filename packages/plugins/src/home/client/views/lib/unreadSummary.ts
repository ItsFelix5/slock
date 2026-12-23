import { formatLastSeen } from "@slock/blockkit";
import { service } from "@slock/core/solid";
import type { Message } from "@slock/types";

const env = service("env");

export function unreadSummary(opts: {
  mentions?: number;
  lastRead?: number;
  currentUserId?: string;
  loadedMessages?: Message[];
  now?: number;
}): string {
  const now = opts.now ?? env.now();
  const parts: string[] = [];
  if (opts.mentions) parts.push(`${opts.mentions} mention${opts.mentions === 1 ? "" : "s"}`);
  const { lastRead } = opts;
  if (opts.loadedMessages && lastRead != null) {
    const count = opts.loadedMessages.filter(
      (m) => !m.deleted && parseFloat(m.ts) * 1000 > lastRead && m.userId !== opts.currentUserId,
    ).length;
    if (count) parts.push(`${count} unread message${count === 1 ? "" : "s"}`);
  }
  if (!parts.length) parts.push("Unread");
  if (opts.lastRead) parts.push(`since ${formatLastSeen(opts.lastRead, now)}`);
  return parts.join(" · ");
}
