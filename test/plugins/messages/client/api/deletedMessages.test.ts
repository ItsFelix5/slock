import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { createHost } from "@slock/core";
import { setHost, solidReactive } from "@slock/core/solid";
import {
  deletedThreadSize,
  isMergeableDeleted,
  isReadable,
  isShown,
} from "@slock/plugins/messages/client/api/deletedMessages";
import { createFakeEnv } from "../../../../support/core";
import { message, slackTs } from "../messageFixture";

let host: ReturnType<typeof createHost>;
let keeps: boolean;

beforeEach(async () => {
  keeps = true;
  host = createHost({ env: createFakeEnv(), reactive: solidReactive });
  setHost(host);
  await host.register({ id: "logger", setup: (ctx) => ctx.add("messages.retain", () => keeps) });
});

afterEach(() => host.stop());

const reply = message(slackTs(2), { deleted: true });
const single = message(slackTs(1), { deleted: true });
const wholeThread = message(slackTs(1), { deleted: true, deletedReplies: [reply], replyCount: 0 });
const rootOnly = message(slackTs(1), { deleted: true, deletedReplies: [reply], replyCount: 2 });

describe("deleted messages", () => {
  test("a deleted thread is told apart from a deleted root", () => {
    expect([single, rootOnly, wholeThread].map(deletedThreadSize)).toEqual([0, 0, 1]);
    expect([single, rootOnly, wholeThread].map(isMergeableDeleted)).toEqual([true, false, false]);
  });

  test("without the logger only a root with live replies stays, unreadable", () => {
    keeps = false;
    expect([single, reply, wholeThread, rootOnly].map(isShown)).toEqual([
      false,
      false,
      false,
      true,
    ]);
    expect(isReadable(rootOnly)).toBe(false);
  });
});
