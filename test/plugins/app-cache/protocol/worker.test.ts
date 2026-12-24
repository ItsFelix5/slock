import { expect, test } from "bun:test";
import {
  appCacheWorker,
  retiringWorker,
} from "../../../../packages/plugins/src/app-cache/protocol/worker";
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

async function navigateSlowly(fake: Awaited<ReturnType<typeof installed>>, path: string) {
  const { respond } = fake.network;
  const late = Promise.withResolvers<Response>();
  fake.network.respond = () => late.promise;
  const served = fake.navigate(path);
  await Bun.sleep(5);
  late.resolve(await respond(path));
  return served;
}

test("a quick server is preferred, so a new deploy shows at once", async () => {
  const fake = await installed();
  fake.network.respond = () => html("/assets/boot-2.js");

  const response = await fake.navigate("/");

  expect(await response?.text()).toContain("boot-2");
  expect(fake.stores.has("slock-pages-one")).toBe(false);
  expect(fake.network.updates).toBe(1);
});

test("a slow server gets the cached page, and its answer is kept under its own path", async () => {
  const fake = await installed();
  fake.network.respond = () => html("/assets/boot-1.js", "/assets/chunk-1.js");

  const response = await navigateSlowly(fake, "/C1");

  expect(await response?.text()).not.toContain("chunk-1");
  expect(fake.pathsIn("slock-pages-one")).toEqual(["/", "/C1"]);
});

test("a slow new deploy shows the old page once and then updates", async () => {
  const fake = await installed();
  fake.network.respond = () => html("/assets/boot-2.js");

  const response = await navigateSlowly(fake, "/");

  expect(await response?.text()).toContain("boot-1");
  expect(fake.stores.has("slock-pages-one")).toBe(false);
  expect(fake.network.updates).toBe(1);
});

test("being offline shows the cached page", async () => {
  const fake = await installed();
  fake.network.respond = () => Promise.reject(new Error("offline"));

  const response = await fake.navigate("/C1");

  expect(await response?.text()).toContain("boot-1");
  expect(fake.pathsIn("slock-pages-one")).toEqual(["/"]);
});

test("a server that never answers does not hold up the cached page", async () => {
  const fake = await installed();
  fake.network.respond = () => new Promise<Response>(() => {});

  const response = await fake.respondTo("/");

  expect(await response?.text()).toContain("boot-1");
});

test("a server error shows the cached page and leaves it alone", async () => {
  const fake = await installed();
  fake.network.respond = () => new Response("bad gateway", { status: 502 });

  const response = await fake.navigate("/");

  expect(await response?.text()).toContain("boot-1");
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

test("the retiring worker removes an installed one and reloads its pages", async () => {
  const fake = fakeWorkerScope();
  await fake.scope.caches.open("slock-assets-old");
  await fake.scope.caches.open("someone-elses");
  retiringWorker(fake.scope);

  await fake.dispatch("activate");

  expect([...fake.stores.keys()]).toEqual(["someone-elses"]);
  expect(fake.network.unregistered).toBe(true);
  expect(fake.reloaded).toEqual([`${ORIGIN}/C1`]);
});

test("the retiring worker does not reload when there was nothing to remove", async () => {
  const fake = fakeWorkerScope();
  retiringWorker(fake.scope);

  await fake.dispatch("activate");

  expect(fake.network.unregistered).toBe(true);
  expect(fake.reloaded).toEqual([]);
});
