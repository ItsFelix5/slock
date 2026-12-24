import { afterAll, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { workerScript } from "../../../../packages/plugins/src/app-cache/server";
import { fakeWorkerScope } from "../protocol/fakeWorkerScope";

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
