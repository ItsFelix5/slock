import { describe, expect, test } from "bun:test";
import type { Channel } from "@slock/types";
import { flush } from "solid-js";
import { ch } from "../../../../support/slack";
import { startChannels } from "./channelsHarness";

const id = ch("C9");
const joined: Channel = {
  archived: false,
  id,
  name: "joined",
  private: false,
  topic: "",
  unread: false,
};

describe("channel membership", () => {
  test("joining, leaving and rejoining update subscribers", async () => {
    const h = await startChannels({});
    const member = h.observe(() => h.store.isChannelMember(id));
    const listed = h.observe(() => h.store.channels().some((c) => c.id === id));
    flush();
    h.store.addJoinedChannel(joined);
    flush();
    h.store.markChannelLeft(id);
    flush();
    h.store.addJoinedChannel(joined);
    flush();
    expect(member).toEqual([false, true, false, true]);
    expect(listed).toEqual([false, true, false, true]);
    expect(h.store.channelById(id)?.name).toBe("joined");
    h.stop();
  });
});
