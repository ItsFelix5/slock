import { afterEach, describe, expect, test } from "bun:test";
import { createHost } from "@slock/core";
import { setHost, solidReactive } from "@slock/core/solid";
import type { Services } from "@slock/core/types";
import type { Ts } from "@slock/types";
import { createFakeEnv, partialService } from "../../../support/core";
import { ch } from "../../../support/slack";
import { message, slackTs } from "./messageFixture";

const CHANNEL = ch("C1");

let stop: (() => Promise<unknown>) | undefined;

afterEach(async () => {
  await stop?.();
  stop = undefined;
});

async function startActions(confirm: () => Promise<boolean>) {
  const host = createHost({ env: createFakeEnv(), reactive: solidReactive });
  setHost(host);
  stop = () => host.stop();
  const dismissed: Ts[] = [];
  const deleted: Ts[] = [];
  await host.register({
    id: "services",
    setup: (ctx) => {
      ctx.provide("shell.dialogs", partialService<Services["shell.dialogs"]>({ confirm }));
      ctx.provide("feedback", partialService<Services["feedback"]>({}));
      ctx.provide(
        "messages",
        partialService<Services["messages"]>({
          deleteMessageAt: (_channelId, ts) => {
            deleted.push(ts);
            return Promise.resolve(true);
          },
          dismissMessage: (_channelId, ts) => void dismissed.push(ts),
        }),
      );
    },
  });
  const { deleteOrDismissMessage } = await import(
    "../../../../packages/plugins/src/messages/client/messageActions"
  );
  return { deleteOrDismissMessage, deleted, dismissed };
}

describe("deleteOrDismissMessage", () => {
  test("ephemeral messages are dismissed locally without asking", async () => {
    let asked = false;
    const { deleteOrDismissMessage, deleted, dismissed } = await startActions(() => {
      asked = true;
      return Promise.resolve(true);
    });
    const ts = slackTs(100);

    expect(await deleteOrDismissMessage(CHANNEL, message(ts, { isEphemeral: true }))).toBe(true);
    expect(dismissed).toEqual([ts]);
    expect(deleted).toEqual([]);
    expect(asked).toBe(false);
  });

  test("deleted messages dismiss every grouped member", async () => {
    const { deleteOrDismissMessage, dismissed } = await startActions(() => Promise.resolve(true));
    const first = slackTs(100);
    const second = slackTs(200);

    await deleteOrDismissMessage(
      CHANNEL,
      message(first, { deleted: true, grouped: [message(first), message(second)] }),
    );
    expect(dismissed).toEqual([first, second]);
  });

  test("live messages are only deleted after confirmation", async () => {
    let asked = false;
    const { deleteOrDismissMessage, deleted } = await startActions(() => {
      asked = true;
      return Promise.resolve(false);
    });
    const ts = slackTs(100);

    expect(await deleteOrDismissMessage(CHANNEL, message(ts))).toBe(false);
    expect(asked).toBe(true);
    expect(deleted).toEqual([]);
  });
});
