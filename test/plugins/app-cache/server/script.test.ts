import { afterAll, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createHost } from "@slock/core";
import { runHttp } from "@slock/core/http";
import { setHost } from "@slock/core/services";
import { createInstance } from "../../../../packages/core/src/server/instance";
import setup, { workerScript } from "../../../../packages/plugins/src/app-cache/server";
import { fakeWorkerScope, ORIGIN } from "../protocol/fakeWorkerScope";

const clientDir = mkdtempSync(join(tmpdir(), "app-cache-"));
mkdirSync(join(clientDir, "assets"));
for (const name of ["boot-1.js", "boot-1.js.map", "boot-1.js.br", "boot-1.js.gz", "app-1.css"])
  writeFileSync(join(clientDir, "assets", name), "");
afterAll(() => rmSync(clientDir, { force: true, recursive: true }));

test("the served script runs on its own and caches the built assets", async () => {
  const fake = fakeWorkerScope();

  new Function("self", await workerScript(clientDir))(fake.scope);
  await fake.dispatch("install");

  const cached = [...fake.stores].find(([name]) => name.startsWith("slock-assets-"))?.[1];
  expect([...(cached?.keys() ?? [])]).toEqual(["/assets/app-1.css", "/assets/boot-1.js"]);
});

test("without a build the script retires the worker", async () => {
  const host = createHost();
  setHost(host);
  const instance = createInstance({ dataDir: clientDir, dev: true, port: 0, units: [] });
  await host.register(
    { id: "instance", setup: (ctx) => ctx.provide("instance", instance) },
    { id: "app-cache", setup },
  );
  const url = new URL(`${ORIGIN}/sw.js`);
  const response = await runHttp(host.items("http"), {
    req: new Request(url),
    upgrade: () => false,
    url,
  });
  const fake = fakeWorkerScope();
  await fake.scope.caches.open("slock-assets-old");

  new Function("self", (await response?.clone().text()) ?? "")(fake.scope);
  await fake.dispatch("activate");

  expect(response?.headers.get("content-type")).toBe("text/javascript");
  expect(fake.network.unregistered).toBe(true);
  await host.stop();
});
