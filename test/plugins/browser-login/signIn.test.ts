import { expect, test } from "bun:test";
import { createSignIn } from "../../../packages/plugins/src/browser-login/client/signIn";

const link = "slack://T0000000001/magic-login/abc";

function harness() {
  const connected: string[] = [];
  const offered: (string | undefined)[] = [];
  const signIn = createSignIn({
    connect: (value) => Promise.resolve(connected.push(value)),
    failed: () => {},
    offer: (value) => offered.push(value),
  });
  return { connected, offered, signIn };
}

test("finishes by itself only a sign-in that was started here, and once", () => {
  const { connected, offered, signIn } = harness();
  signIn.arrived(link);
  expect(connected).toEqual([]);
  expect(offered).toEqual([link]);

  signIn.expect();
  signIn.arrived("slack://open");
  signIn.arrived(link);
  expect(connected).toEqual([link]);
  signIn.arrived(link);
  expect(connected).toEqual([link]);
});

test("reports why a link did not work", async () => {
  const reasons: unknown[] = [];
  const signIn = createSignIn({
    connect: () => Promise.reject(new Error("used already")),
    failed: (reason) => reasons.push(reason),
    offer: () => {},
  });
  await signIn.use(link);
  expect(reasons).toEqual([undefined, new Error("used already")]);
});
