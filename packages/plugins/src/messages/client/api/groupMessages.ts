import type { Message } from "@slock/types";
import { isUnreadDividerBoundary } from "../lib/unreadDivider";

const VERBS: Record<string, string> = {
  channel_join: "joined",
  channel_leave: "left",
  group_join: "joined",
  group_leave: "left",
};

const NAMED_USERS = 3;

function summarizeMembership(run: Message[]) {
  const users = [...new Set(run.map((m) => m.userId))];
  const named = users.slice(0, NAMED_USERS).map((id) => `<@${id}>`);
  const hidden = users.length - named.length;
  const names =
    hidden > 0
      ? `${named.join(", ")} and ${hidden} other${hidden === 1 ? "" : "s"}`
      : named.length > 1
        ? `${named.slice(0, -1).join(", ")} and ${named.at(-1)}`
        : (named[0] ?? "");
  return `${names} ${VERBS[run[0]?.subtype ?? ""]} the channel`;
}

export function createMessageGrouper(isMergeableDeleted: (message: Message) => boolean) {
  let cache = new Map<string, { tsList: string; summary: Message }>();
  const groupKey = (message: Message) =>
    isMergeableDeleted(message)
      ? `deleted ${message.day}`
      : message.subtype && VERBS[message.subtype];

  return (messages: Message[], unreadAnchor?: number): Message[] => {
    const next = new Map<string, { tsList: string; summary: Message }>();
    const result: Message[] = [];
    let run: Message[] = [];
    let runKey: string | undefined;
    const flush = () => {
      const [first] = run;
      if (run.length === 1 && first) result.push(first);
      else if (first) {
        const tsList = run.map((m) => m.ts).join(",");
        const cached = cache.get(first.ts);
        const entry =
          cached?.tsList === tsList
            ? cached
            : {
                summary: {
                  ...first,
                  grouped: run,
                  text: first.deleted ? first.text : summarizeMembership(run),
                },
                tsList,
              };
        next.set(first.ts, entry);
        result.push(entry.summary);
      }
      run = [];
    };
    for (const message of messages) {
      const key = groupKey(message);
      const startsUnread =
        unreadAnchor !== undefined && isUnreadDividerBoundary(message, run.at(-1), unreadAnchor);
      if (!key || key !== runKey || startsUnread) flush();
      runKey = key;
      if (key) run.push(message);
      else result.push(message);
    }
    flush();
    cache = next;
    return result;
  };
}
