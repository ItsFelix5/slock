import { expect, test } from "bun:test";
import { createSignIn } from "../../../packages/plugins/src/browser-login/client/signIn";

const link = "slack://T0000000001/magic-login/abc";

test("signs in with a link as soon as it arrives, once", async () => {
  const connected: string[] = [];
  const busy: boolean[] = [];
  const signIn = createSignIn({
    busy: (on) => busy.push(on),
    connect: (value) => Promise.resolve(connected.push(value)),
    failed: () => {},
  });
  await signIn("slack://open");
  await Promise.all([signIn(link), signIn(` ${link} `)]);
  expect(connected).toEqual([link]);
  expect(busy).toEqual([true, false]);
});

test("reports why a link did not work, and lets it be tried again", async () => {
  const reasons: unknown[] = [];
  let attempts = 0;
  const signIn = createSignIn({
    busy: () => {},
    connect: () => (++attempts === 1 ? Promise.reject(new Error("offline")) : Promise.resolve()),
    failed: (reason) => reasons.push(reason),
  });
  await signIn(link);
  await signIn(link);
  expect(attempts).toBe(2);
  expect(reasons).toEqual([undefined, new Error("offline"), undefined]);
});
