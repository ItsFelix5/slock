import { expect, test } from "bun:test";
import {
  createLifecycle,
  EXIT_AFTER_MS,
  LISTEN_AFTER_MS,
} from "../../../../packages/plugins/src/desktop/server/lifecycle";
import { createFakeEnv } from "../../../support/core";

function harness(staysAlive: boolean) {
  const env = createFakeEnv();
  const log: string[] = [];
  const lifecycle = createLifecycle({
    env,
    exit: () => log.push("exit"),
    listen: () => log.push("listen"),
    staysAlive: () => staysAlive,
    stopListening: () => log.push("stop"),
  });
  return { env, lifecycle, log };
}

test("listens shortly after the last window closes, and a reload does not count", () => {
  const { env, lifecycle, log } = harness(true);
  lifecycle.opened("a");
  lifecycle.opened("b");
  lifecycle.closed("a");
  env.advance(EXIT_AFTER_MS);
  expect(log).toEqual(["stop", "stop"]);

  lifecycle.closed("b");
  env.advance(LISTEN_AFTER_MS - 1);
  lifecycle.opened("c");
  env.advance(EXIT_AFTER_MS);
  expect(log).toEqual(["stop", "stop", "stop"]);

  lifecycle.closed("c");
  env.advance(EXIT_AFTER_MS);
  expect(log.at(-1)).toBe("listen");
});

test("exits when nothing would show that it is still running", () => {
  const { env, lifecycle, log } = harness(false);
  lifecycle.idle();
  env.advance(EXIT_AFTER_MS);
  expect(log).toEqual(["listen", "exit"]);
});
