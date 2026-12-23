import { describe, expect, test } from "bun:test";
import type { ActivityItem, Message, Ts, User } from "@slock/types";
import { flush } from "solid-js";
import { createActivityItems } from "../../../../../packages/plugins/src/activity/client/store/activityItems";
import { createDeletedMessages } from "../../../../../packages/plugins/src/activity/client/store/deletedMessages";
import { ch, stamp, uid } from "../../../../support/slack";

const me: User = { avatarColor: "", id: uid("U1"), name: "me" };
const ROOT = stamp("100.0");
const FIRST = stamp("101.0");
const SECOND = stamp("102.0");

function item(id: string, patch: Partial<ActivityItem> = {}): ActivityItem {
  return {
    channelId: ch("C1"),
    id,
    kind: "thread_reply",
    text: id,
    threadTs: ROOT,
    time: 1,
    ts: FIRST,
    unread: true,
    unreadCount: 2,
    userId: uid("U2"),
    ...patch,
  };
}

function reply(ts: Ts): Message {
  return {
    day: "",
    id: ts,
    kind: "normal",
    text: `reply ${ts}`,
    threadTs: ROOT,
    ts,
    userId: uid("U2"),
  };
}

function seed(items: ReturnType<typeof createActivityItems>, ...entries: ActivityItem[]) {
  items.update((list) => {
    list.push(...entries);
  });
  flush();
}

function setup(newestReply?: (threadTs: Ts, deletedTs: Ts) => Message | undefined) {
  const items = createActivityItems();
  const deleted = createDeletedMessages({
    currentUser: () => me,
    items,
    newestReply,
    resolveActivityEntry: (entry, batch) => {
      const message = batch?.get(`${entry.channelId}:${entry.ts}`);
      return { ...entry, text: message?.text ?? "", userId: message?.userId ?? entry.userId };
    },
  });
  return { deleted, items };
}

describe("a deleted thread root", () => {
  test("removes every unread entry of the thread", () => {
    const { deleted, items } = setup();
    seed(items, item("a"), item("b", { ts: SECOND }), item("c", { threadTs: stamp("500.0") }));
    deleted.removeThreadActivity(ch("C1"), ROOT);
    flush();
    expect(items.list.map((entry) => entry.id)).toEqual(["c"]);
  });

  test("leaves the same thread timestamp in another channel alone", () => {
    const { deleted, items } = setup();
    seed(items, item("a"), item("other", { channelId: ch("C2") }));
    deleted.removeThreadActivity(ch("C1"), ROOT);
    flush();
    expect(items.list.map((entry) => entry.id)).toEqual(["other"]);
  });

  test("keeps mentions of the root that are not thread replies", () => {
    const { deleted, items } = setup();
    seed(items, item("m", { kind: "mention" }));
    deleted.removeThreadActivity(ch("C1"), ROOT);
    flush();
    expect(items.list.map((entry) => entry.id)).toEqual(["m"]);
  });
});

describe("a deleted reply", () => {
  test("drops the entry when no earlier reply is known", () => {
    const { deleted, items } = setup(() => undefined);
    seed(items, item("a"));
    deleted.removeActivityForMessage(ch("C1"), FIRST);
    flush();
    expect(items.list).toHaveLength(0);
  });

  test("falls back to the newest remaining reply with one less unread", () => {
    const { deleted, items } = setup(() => reply(FIRST));
    seed(items, item("a", { ts: SECOND }));
    deleted.removeActivityForMessage(ch("C1"), SECOND);
    flush();
    const [entry] = items.list;
    expect(items.list).toHaveLength(1);
    expect(entry?.ts).toBe(FIRST);
    expect(entry?.text).toBe(`reply ${FIRST}`);
    expect(entry?.unreadCount).toBe(1);
  });

  test("is gone when the remaining reply is my own", () => {
    const own = { ...reply(FIRST), userId: me.id };
    const { deleted, items } = setup(() => own);
    seed(items, item("a", { ts: SECOND }));
    deleted.removeActivityForMessage(ch("C1"), SECOND);
    flush();
    expect(items.list).toHaveLength(0);
  });

  test("ignores entries for other messages", () => {
    const { deleted, items } = setup(() => undefined);
    seed(items, item("a", { ts: SECOND }));
    deleted.removeActivityForMessage(ch("C1"), FIRST);
    flush();
    expect(items.list.map((entry) => entry.id)).toEqual(["a"]);
  });
});
