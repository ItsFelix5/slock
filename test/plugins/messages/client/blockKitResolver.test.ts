import { afterEach, describe, expect, test } from "bun:test";
import { createHost } from "@slock/core";
import { setHost, solidReactive } from "@slock/core/solid";
import type { Services } from "@slock/core/types";
import type { DirectMessage, UserId } from "@slock/types";
import { createSignal } from "solid-js";
import { createFakeEnv, partialService } from "../../../support/core";
import { ch, uid } from "../../../support/slack";
import { user } from "../../users/client/startUsers";

const CHANNEL = ch("C1");
const GROUP = ch("G1");
const DM = ch("D1");
const ME = uid("U1");
const INSIDE = uid("U2");
const OUTSIDE = uid("U3");

let stop: (() => Promise<unknown>) | undefined;

afterEach(async () => {
  await stop?.();
  stop = undefined;
});

const dms = new Map<string, DirectMessage>([
  [GROUP, { id: GROUP, memberIds: [INSIDE], unread: false }],
  [DM, { id: DM, unread: false, userId: INSIDE }],
]);

async function startResolver() {
  const host = createHost({ env: createFakeEnv(), reactive: solidReactive });
  setHost(host);
  stop = () => host.stop();
  await host.register({
    id: "services",
    setup: (ctx) => {
      ctx.provide(
        "users",
        partialService<Services["users"]>({
          currentUserId: createSignal<UserId | undefined>(ME)[0],
          userById: (id) => user(id),
        }),
      );
      ctx.provide(
        "dms",
        partialService<Services["dms"]>({
          dmById: (id) => dms.get(id),
        }),
      );
      ctx.provide("titles", partialService<Services["titles"]>({}));
    },
  });
  const { createBlockKitResolver } = await import(
    "../../../../packages/plugins/src/messages/client/blockKitResolver"
  );
  return createBlockKitResolver(() => []);
}

describe("resolveUser outsideChannel", () => {
  test("channels never flag, their members are not loaded", async () => {
    const resolver = await startResolver();
    expect(resolver.resolveUser(OUTSIDE, CHANNEL)?.outsideChannel).toBe(false);
    expect(resolver.resolveUser(OUTSIDE)?.outsideChannel).toBe(false);
  });

  test("never flags yourself", async () => {
    const resolver = await startResolver();
    expect(resolver.resolveUser(ME, GROUP)?.outsideChannel).toBe(false);
  });

  test("group chats and DMs use their own people", async () => {
    const resolver = await startResolver();
    expect(resolver.resolveUser(INSIDE, GROUP)?.outsideChannel).toBe(false);
    expect(resolver.resolveUser(OUTSIDE, GROUP)?.outsideChannel).toBe(true);
    expect(resolver.resolveUser(INSIDE, DM)?.outsideChannel).toBe(false);
    expect(resolver.resolveUser(OUTSIDE, DM)?.outsideChannel).toBe(true);
  });
});
