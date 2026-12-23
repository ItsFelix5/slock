import { describe, expect, test } from "bun:test";
import type { Channel } from "@slock/types";
import { createSignal, flush } from "solid-js";
import { ch } from "../../../../support/slack";
import { startChannels } from "./channelsHarness";

const channel = (id: string, name: string): Channel => ({
  archived: false,
  id: ch(id),
  name,
  private: false,
  topic: "",
  unread: false,
});

describe("channelById", () => {
  test("returns the same object until the channel changes", async () => {
    const h = await startChannels({ channels: [channel("C1", "one"), channel("C2", "two")] });
    h.store.patchChannel(ch("C1"), { topic: "hello" });
    flush();
    const patched = h.store.channelById(ch("C1"));
    expect(patched?.topic).toBe("hello");
    expect(h.store.channelById(ch("C1"))).toBe(patched);
    expect(h.store.channelById(ch("C2"))).toBe(h.store.channelById(ch("C2")));
    h.store.patchChannel(ch("C1"), { topic: "bye" });
    flush();
    expect(h.store.channelById(ch("C1"))?.topic).toBe("bye");
    expect(h.store.channelById(ch("C1"))).not.toBe(patched);
    h.stop();
  });

  test("a decorator runs once per change, not once per read", async () => {
    const [suffix, setSuffix] = createSignal("");
    let runs = 0;
    const h = await startChannels({
      channels: [channel("C1", "one")],
      decorate: (c) => {
        runs++;
        return { ...c, name: c.name + suffix() };
      },
    });
    for (let i = 0; i < 5; i++) h.store.channelById(ch("C1"));
    expect(runs).toBe(1);
    setSuffix("!");
    flush();
    expect(h.store.channelById(ch("C1"))?.name).toBe("one!");
    h.stop();
  });
});
