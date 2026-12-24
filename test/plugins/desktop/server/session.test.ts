import { expect, test } from "bun:test";
import {
  createSessionStore,
  splitSecrets,
} from "../../../../packages/plugins/src/desktop/server/session";
import { fakeSecrets, session } from "./fixtures";

test("nothing reaches the keyring until asked", async () => {
  const { kept, secrets } = fakeSecrets();
  const store = createSessionStore(secrets);
  await store.update(session());
  expect(kept.value).toBeNull();

  await store.setStaySignedIn(true);
  expect(kept.value).toContain("xoxc-1");
  await store.update(session({ muted: ["C1"] }));
  expect(kept.value).toContain("C1");

  await store.setStaySignedIn(false);
  expect(kept.value).toBeNull();
});

test("a later start picks the session up again, and signing out removes it", async () => {
  const { kept, secrets } = fakeSecrets(JSON.stringify(session()));
  const store = createSessionStore(secrets);
  await store.restore();
  expect(store.current()).toEqual(session());
  expect(store.staysSignedIn()).toBe(true);

  await store.forget();
  expect(store.current()).toBeUndefined();
  expect(store.staysSignedIn()).toBe(false);
  expect(kept.value).toBeNull();
});

test("ignores a damaged entry", async () => {
  for (const raw of ["{", "1", JSON.stringify({ creds: { token: "x" } })]) {
    const store = createSessionStore(fakeSecrets(raw).secrets);
    await store.restore();
    expect(store.current()).toBeUndefined();
    expect(store.staysSignedIn()).toBe(false);
  }
});

test("cannot remember a sign-in it has not seen", () => {
  const store = createSessionStore(fakeSecrets().secrets);
  expect(store.setStaySignedIn(true)).rejects.toThrow();
});

test("spreads a long session over entries small enough for Windows", async () => {
  const kept = new Map<string, string>();
  const secrets = splitSecrets({
    delete: (name) => Promise.resolve(kept.delete(name)),
    get: (name) => Promise.resolve(kept.get(name) ?? null),
    set: (name, value) => Promise.resolve(kept.set(name, value)),
  });
  const long = "é🎉".repeat(2000);
  await secrets.set(long);
  expect(kept.size).toBeGreaterThan(1);
  expect(Math.max(...[...kept.values()].map((value) => value.length))).toBeLessThanOrEqual(1200);
  expect(await secrets.get()).toBe(long);

  await secrets.set("short");
  expect(kept.size).toBe(1);
  expect(await secrets.get()).toBe("short");
  await secrets.delete();
  expect([kept.size, await secrets.get()]).toEqual([0, null]);
});
