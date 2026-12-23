import { expect, test } from "bun:test";
import type { Services } from "@slock/core/types";
import type { UserId } from "@slock/types";
import { createRoot, createSignal, flush } from "solid-js";
import { createFakeEnv, partialService } from "../../../support/core";
import { elapse, jsonReply, settle, startQueryHost } from "../../../support/queryHost";
import { ch, uid } from "../../../support/slack";

const ids = [uid("U1"), uid("U2"), uid("U3"), uid("U4")];

async function start(list: { complete: boolean; people: number }, exactOnly = false) {
  const env = createFakeEnv(1, 1_000_000);
  env.fetch.respond(/\/counts$/, () => jsonReply({ counts: { apps: 0, people: list.people } }));
  env.fetch.respond(/\/people$/, () => jsonReply({ complete: list.complete, ids }));
  const asked: unknown[] = [];
  const [connected, setConnected] = createSignal(false);
  const [presence, setPresence] = createSignal<Partial<Record<UserId, "active" | "away">>>({});
  const host = await startQueryHost(env);
  await host.register({
    id: "services",
    setup: (ctx) => {
      ctx.provide(
        "realtime",
        partialService<Services["realtime"]>({
          gatewayConnected: connected,
          send: (payload) => asked.push(payload) > 0,
        }),
      );
      ctx.provide(
        "users",
        partialService<Services["users"]>({ knownPresence: (id) => presence()[id] }),
      );
    },
  });
  const { createHeadcount } = await import(
    "../../../../packages/plugins/src/channel-members/client/headcount"
  );
  const { dispose, headcount } = createRoot((dispose) => ({
    dispose,
    headcount: createHeadcount(() => ch("C1"), { exactOnly }),
  }));
  await settle();
  return {
    asked,
    connect: () => {
      setConnected(true);
      flush();
    },
    dispose,
    env,
    headcount,
    reply: (active: number, answered = ids.length) => {
      const replies = ids.slice(0, answered);
      setPresence(
        Object.fromEntries(replies.map((id, index) => [id, index < active ? "active" : "away"])),
      );
      flush();
    },
  };
}

test("presence is asked once connected, then every minute until closed", async () => {
  const h = await start({ complete: true, people: 4 });
  expect(h.headcount.counts()?.people).toBe(4);
  expect(h.asked).toEqual([]);
  h.connect();
  expect(h.asked).toEqual([{ ids, type: "query_presence" }]);
  expect(h.headcount.online()).toBeUndefined();
  h.reply(3);
  expect(h.headcount.online()).toBe(3);
  expect(h.headcount.exactOnline()).toBe(3);
  await elapse(h.env, 60_000);
  expect(h.asked).toHaveLength(2);
  h.dispose();
  await elapse(h.env, 120_000);
  expect(h.asked).toHaveLength(2);
});

test("nobody online reads as zero", async () => {
  const h = await start({ complete: true, people: 4 });
  h.reply(0);
  expect(h.headcount.exactOnline()).toBe(0);
  h.dispose();
});

test("no exact count until Slack has answered for everyone", async () => {
  const h = await start({ complete: true, people: 4 });
  h.reply(1, 2);
  expect(h.headcount.exactOnline()).toBeUndefined();
  h.reply(1);
  expect(h.headcount.exactOnline()).toBe(1);
  h.dispose();
});

test("a shown count stays while someone new is still unanswered", async () => {
  const h = await start({ complete: true, people: 4 });
  h.reply(2);
  h.reply(2, 3);
  expect(h.headcount.exactOnline()).toBe(2);
  h.reply(3);
  expect(h.headcount.exactOnline()).toBe(3);
  h.dispose();
});

test("a partial list gives only an estimate, scaled up and marked approximate", async () => {
  const h = await start({ complete: false, people: 1000 });
  h.reply(1);
  expect(h.headcount.online()).toBe("~250");
  expect(h.headcount.exactOnline()).toBeUndefined();
  h.dispose();
});

test("an exact-only headcount lists people only in channels small enough to count", async () => {
  for (const { listed, people } of [
    { listed: 1, people: 500 },
    { listed: 0, people: 501 },
  ]) {
    const h = await start({ complete: true, people }, true);
    expect(h.env.fetch.calls.filter((call) => call.url.endsWith("/people"))).toHaveLength(listed);
    h.dispose();
  }
});
