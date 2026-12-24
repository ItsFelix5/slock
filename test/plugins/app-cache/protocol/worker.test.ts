import { expect, test } from "bun:test";
import { appCacheWorker } from "../../../../packages/plugins/src/app-cache/protocol/worker";
import { fakeWorkerScope, html, ORIGIN } from "./fakeWorkerScope";

const BUILD = { id: "one", assets: ["/assets/boot-1.js", "/assets/chunk-1.js"] };

async function installed() {
  const fake = fakeWorkerScope();
  fake.network.respond = () => html("/assets/boot-1.js");
  appCacheWorker(fake.scope, BUILD);
  await fake.dispatch("install");
  fake.fetched.length = 0;
  return fake;
}

test("installing caches every asset and the app page", async () => {
  const fake = await installed();

  expect(fake.pathsIn("slock-assets-one")).toEqual(BUILD.assets);
  expect(fake.pathsIn("slock-pages-one")).toEqual(["/"]);
});

test("a page comes from the cache and is then kept under its own path", async () => {
  const fake = await installed();
  fake.network.respond = () => html("/assets/boot-1.js", "/assets/chunk-1.js");

  const response = await fake.navigate("/C1");

  expect(await response?.text()).not.toContain("chunk-1");
  expect(fake.pathsIn("slock-pages-one")).toEqual(["/", "/C1"]);
  expect(await (await fake.navigate("/C1"))?.text()).toContain("chunk-1");
});

test("a page from a new deploy drops the cached pages and updates the worker", async () => {
  const fake = await installed();
  fake.network.respond = () => html("/assets/boot-2.js");

  await fake.navigate("/");

  expect(fake.stores.has("slock-pages-one")).toBe(false);
  expect(fake.network.updates).toBe(1);
  expect(await (await fake.navigate("/"))?.text()).toContain("boot-2");
});

test("a server error leaves the cached page alone", async () => {
  const fake = await installed();
  fake.network.respond = () => new Response("bad gateway", { status: 502 });

  await fake.navigate("/");

  expect(fake.pathsIn("slock-pages-one")).toEqual(["/"]);
  expect(fake.network.updates).toBe(0);
});

test("the API and public files are left to the network", async () => {
  const fake = await installed();

  expect(await fake.navigate("/api/auth/callback")).toBeUndefined();
  expect(await fake.navigate("/public/slack-logo.svg")).toBeUndefined();
  expect(await fake.dispatch("fetch", new Request(`${ORIGIN}/api/bootstrap`))).toBeUndefined();
  expect(fake.fetched).toEqual([]);
});

test("assets are served from the cache", async () => {
  const fake = await installed();

  const response = await fake.dispatch("fetch", new Request(`${ORIGIN}/assets/chunk-1.js`));

  expect(await response?.text()).toBe("/assets/chunk-1.js");
  expect(fake.fetched).toEqual([]);
});

test("cached pages are capped without losing the fallback page", async () => {
  const fake = await installed();

  for (let index = 0; index < 60; index++) await fake.navigate(`/C${index}`);

  const paths = fake.pathsIn("slock-pages-one");
  expect(paths).toHaveLength(51);
  expect(paths).toContain("/");
  expect(paths).not.toContain("/C9");
  expect(paths).toContain("/C59");
});

test("activating keeps one previous set of assets for pages still open on it", async () => {
  const fake = fakeWorkerScope();
  for (const name of ["slock-assets-a", "slock-pages-a", "slock-assets-b", "slock-pages-b"])
    await fake.scope.caches.open(name);
  appCacheWorker(fake.scope, BUILD);
  await fake.dispatch("install");

  await fake.dispatch("activate");

  expect([...fake.stores.keys()].sort()).toEqual(["slock-assets-b", "slock-assets-one"]);
});
