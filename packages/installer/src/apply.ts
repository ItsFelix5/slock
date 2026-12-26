import { existsSync } from "node:fs";
import { cp, mkdir, mkdtemp, readdir, rename, rm } from "node:fs/promises";
import { join } from "node:path";
import { BINARY, compileServer } from "./binary";
import { buildBase, type ClientBuild, linkClient } from "./client";
import { formatBytes } from "./confirm";
import { linkServer } from "./linkServer";
import { PUBLIC_DIR } from "./paths";
import type { Plan } from "./plan";
import { writePrecompressed } from "./precompress";
import { origin } from "./sources";
import { type Unit, writeUnitManifest } from "./units";

// The instance's own way to update itself, and where it updates from.
const UPDATER = "plugin.js";
const ORIGIN = "slock.json";
const SWAPPED = ["plugins", "client", "server.js", BINARY, UPDATER, ORIGIN];

export const instancePaths = (dir: string) => ({
  data: join(dir, "data"),
  next: join(dir, ".next"),
  plugins: join(dir, "plugins"),
  previous: join(dir, ".previous"),
  root: dir,
});

const OLD = ".old-";

// Sets the replaced version aside in one step, so nothing can put it back, then deletes what it
// can. Windows will not delete a program that is still running, which the next change retries.
export async function retire(root: string): Promise<void> {
  const { previous } = instancePaths(root);
  if (existsSync(previous))
    await rename(previous, join(await mkdtemp(join(root, OLD)), "previous"));
  for (const name of await readdir(root)) {
    if (!name.startsWith(OLD)) continue;
    await rm(join(root, name), { force: true, recursive: true }).catch((error) =>
      console.warn(`could not delete ${name} yet: ${error}`),
    );
  }
}

export async function recover(dir: string): Promise<void> {
  const { previous, root } = instancePaths(dir);
  if (!existsSync(previous)) return;
  for (const name of await readdir(previous)) {
    await rm(join(root, name), { force: true, recursive: true });
    await rename(join(previous, name), join(root, name));
  }
  await rm(previous, { force: true, recursive: true });
}

async function installDependencies(next: string, plan: Plan): Promise<void> {
  const wanted = new Map<string, string>();
  for (const { manifest, meta } of plan.result)
    for (const [name, range] of Object.entries(meta.dependencies)) {
      const other = wanted.get(name);
      if (other && other !== range)
        throw new Error(`${manifest.id} wants ${name}@${range} but another plugin wants ${other}`);
      wanted.set(name, range);
    }
  if (wanted.size === 0) return;
  await Bun.write(
    join(next, "package.json"),
    JSON.stringify({ dependencies: Object.fromEntries(wanted) }),
  );
  const install = Bun.spawn([process.execPath, "install", "--production", "--ignore-scripts"], {
    cwd: next,
    stderr: "inherit",
    stdout: "inherit",
  });
  if ((await install.exited) !== 0) throw new Error("dependency install failed");
}

async function writeFile(path: string, contents: Blob) {
  await Bun.write(path, contents);
  await writePrecompressed(path, contents);
}

async function writeClient(dir: string, client: ClientBuild) {
  const pages = [
    ["index.html", false],
    ["index.bootstrap.html", true],
  ] as const;
  await Promise.all([
    ...[...client.files].map(([url, { contents }]) => writeFile(join(dir, url), contents)),
    ...pages.map(([name, preload]) =>
      writeFile(join(dir, name), new Blob([client.html(preload)], { type: "text/html" })),
    ),
  ]);
  await cp(PUBLIC_DIR, join(dir, "public"), { recursive: true });
}

async function assemble(dir: string, plan: Plan, compile: boolean): Promise<void> {
  const { next } = instancePaths(dir);
  await rm(next, { force: true, recursive: true });
  await mkdir(join(next, "plugins"), { recursive: true });
  const units: Unit[] = [];
  for (const unit of plan.result) {
    const copy = { ...unit, dir: join(next, "plugins", unit.manifest.id) };
    await cp(unit.dir, copy.dir, { recursive: true });
    await writeUnitManifest(copy);
    units.push(copy);
  }
  await installDependencies(next, plan);
  const base = await buildBase(true);
  const client = await linkClient(units, base, true);
  await linkServer(units, join(next, "server.js"));
  await writeClient(join(next, "client"), client);
  const updater = await Bun.file(join(import.meta.dir, "bootstrap.ts")).text();
  await Bun.write(join(next, UPDATER), new Bun.Transpiler({ loader: "ts" }).transformSync(updater));
  await Bun.write(join(next, ORIGIN), JSON.stringify(await origin()));
  if (compile) await compileServer(next);
  await rm(join(next, "node_modules"), { force: true, recursive: true });
  await rm(join(next, "bun.lock"), { force: true });
  const bytes = [...client.files.values()].reduce((sum, { contents }) => sum + contents.size, 0);
  console.log(
    `built ${units.length} plugins, client ${client.files.size} files ${formatBytes(bytes)}, ${client.preloads.length} modulepreload`,
  );
}

// A ref with nothing new to build is still the one later updates should follow.
export async function followOrigin(dir: string): Promise<void> {
  const file = join(instancePaths(dir).root, ORIGIN);
  if (existsSync(file)) await Bun.write(file, JSON.stringify(await origin()));
}

export async function applyPlan(dir: string, plan: Plan, compile = false): Promise<void> {
  const { next, previous, root } = instancePaths(dir);
  await recover(dir);
  try {
    // An instance that has a binary keeps it up to date, or it would go on running the old build.
    await assemble(dir, plan, compile || existsSync(join(root, BINARY)));
    await mkdir(previous, { recursive: true });
    for (const name of SWAPPED) {
      if (existsSync(join(root, name))) await rename(join(root, name), join(previous, name));
      if (existsSync(join(next, name))) await rename(join(next, name), join(root, name));
    }
  } catch (error) {
    await recover(dir);
    throw error;
  } finally {
    await rm(next, { force: true, recursive: true });
  }
  await retire(root);
}
