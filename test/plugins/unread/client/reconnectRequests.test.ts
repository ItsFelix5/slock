import { expect, test } from "bun:test";
import { quiesce } from "../../fuzz/fuzzSlack";
import { createUnreadWorld } from "./fuzzUnreadWorld";

const CALM = { delay: 0, dropApi: 0, dropEvent: 0, duplicate: 0 };

test("a reconnect requests each endpoint once and cancels nothing", async () => {
  const world = await createUnreadWorld(1, [], CALM);
  const { calls } = world.env.fetch;
  const unserved = new Set<object>();
  const push = calls.push.bind(calls);
  calls.push = (...added) => {
    for (const call of added) {
      unserved.add(call);
      const { resolve } = call;
      call.resolve = (response) => {
        unserved.delete(call);
        resolve(response);
      };
    }
    return push(...added);
  };
  const booted = calls.length;
  world.refresh();
  await quiesce();
  const paths = calls.slice(booted).map(({ url }) => url);
  expect(paths).toContain("/api/counts");
  expect(paths).toEqual([...new Set(paths)]);
  expect([...unserved].length).toBe(0);
  await world.stop();
});
