import { afterAll, expect, spyOn, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { instancePaths } from "../../packages/installer/src/apply";
import { runCommand } from "../../packages/installer/src/commands";
import { parseCommand } from "../../packages/installer/src/spec";
import { readUnits } from "../../packages/installer/src/units";

const BUILD_TIMEOUT = 180_000;
const root = mkdtempSync(join(tmpdir(), "installer-external-"));
let commit = "a".repeat(40);

// Stands in for GitHub serving someone else's repository.
const realFetch = globalThis.fetch;
const github = spyOn(globalThis, "fetch").mockImplementation(
  Object.assign(
    async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url === "https://api.github.com/repos/someone/extra/commits/HEAD")
        return new Response(commit);
      if (url !== `https://codeload.github.com/someone/extra/tar.gz/${commit}`)
        return new Response("", { status: 404 });
      const tarball = new Bun.Archive({
        "extra-main/plugin.json": JSON.stringify({ category: "Other", id: "extra", name: "Extra" }),
        "extra-main/client/index.ts": `export default () => ${JSON.stringify(commit)};\n`,
      });
      return new Response(await tarball.blob());
    },
    { preconnect: realFetch.preconnect },
  ),
);

afterAll(() => {
  github.mockRestore();
  rmSync(root, { force: true, recursive: true });
});

const instance = join(root, "instance");
const prompter = { ask: () => Promise.resolve("n"), interactive: false, print: () => {} };
const run = (...args: string[]) =>
  runCommand(parseCommand([...args, "--dir", instance, "--yes", "--force"]), prompter);
const installed = async () =>
  (await readUnits(instancePaths(instance).plugins)).find((unit) => unit.manifest.id === "extra")
    ?.meta.commit;

test(
  "one update fetches an external plugin again",
  async () => {
    await run("install", "core", "https://github.com/someone/extra");
    expect(await installed()).toBe("aaaaaaa");
    commit = "b".repeat(40);
    await run("update");
    expect(await installed()).toBe("bbbbbbb");

    const before = Bun.env.SLOCK_REF;
    Bun.env.SLOCK_REF = "next";
    await run("update");
    if (before === undefined) Reflect.deleteProperty(Bun.env, "SLOCK_REF");
    else Bun.env.SLOCK_REF = before;
    expect(await Bun.file(join(instance, "slock.json")).json()).toMatchObject({ ref: "next" });
  },
  BUILD_TIMEOUT,
);
