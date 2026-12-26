// Runs the installer without a checkout of slock: downloads it, runs it and throws it away.
// It imports nothing of slock's, so that it works as a single downloaded file.
import { existsSync } from "node:fs";
import { mkdir, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const SHA = /^[0-9a-f]{40}$/;
const DEFAULT_REPO = "itsfelix5/slock";

export type Origin = { repo: string; ref: string };

async function getOk(url: string, accept?: string): Promise<Response> {
  const response = await fetch(url, accept ? { headers: { accept } } : undefined);
  if (!response.ok) throw new Error(`${url}: ${response.status} ${response.statusText}`);
  return response;
}

// A full commit id needs no lookup, which GitHub limits to a few an hour without a sign-in.
export async function resolveCommit(repo: string, ref: string): Promise<string> {
  if (SHA.test(ref)) return ref;
  const url = `https://api.github.com/repos/${repo}/commits/${ref}`;
  return (await (await getOk(url, "application/vnd.github.sha")).text()).trim();
}

export async function extractRepo(repo: string, commit: string, into: string) {
  const tarball = await (
    await getOk(`https://codeload.github.com/${repo}/tar.gz/${commit}`)
  ).blob();
  const root = join(into, `${repo.replace("/", "-")}-${commit.slice(0, 7)}`);
  await mkdir(root, { recursive: true });
  await new Bun.Archive(tarball).extract(root);
  const [top] = [...new Bun.Glob("*").scanSync({ cwd: root, onlyFiles: false })];
  return { bytes: tarball.size, root: top ? join(root, top) : root };
}

function flagValue(args: string[], flag: string): string | undefined {
  const at = args.indexOf(flag);
  if (at >= 0) return args[at + 1];
  return args.find((arg) => arg.startsWith(`${flag}=`))?.slice(flag.length + 1);
}

function without(args: string[], flag: string): string[] {
  const at = args.indexOf(flag);
  const rest = at < 0 ? args : [...args.slice(0, at), ...args.slice(at + 2)];
  return rest.filter((arg) => !arg.startsWith(`${flag}=`));
}

// What to download and what to pass to the installer. `home` is where this file is: the copy
// inside an instance works on that instance and keeps to where it came from.
export function planRun(
  argv: string[],
  home: string,
  recorded: Partial<Origin> | undefined,
  env: Record<string, string | undefined>,
) {
  const rest = without(argv, "--ref");
  const args = flagValue(rest, "--dir") || !recorded ? rest : [...rest, "--dir", home];
  const origin: Origin = {
    ref: flagValue(argv, "--ref") ?? env.SLOCK_REF ?? recorded?.ref ?? "HEAD",
    repo: env.SLOCK_REPO ?? recorded?.repo ?? DEFAULT_REPO,
  };
  return { args, origin };
}

function run(command: string[], cwd: string, env: Record<string, string | undefined>) {
  const child = Bun.spawn(command, { cwd, env, stdio: ["inherit", "inherit", "inherit"] });
  return child.exited;
}

async function main(): Promise<number> {
  const home = import.meta.dir;
  const record = join(home, "slock.json");
  const recorded: Partial<Origin> | undefined = existsSync(record)
    ? await Bun.file(record).json()
    : undefined;
  const { args, origin } = planRun(Bun.argv.slice(2), home, recorded, Bun.env);
  const tmp = await mkdtemp(join(tmpdir(), "slock-source-"));
  try {
    const commit = await resolveCommit(origin.repo, origin.ref);
    console.log(`fetching ${origin.repo} at ${commit.slice(0, 7)}`);
    const { root } = await extractRepo(origin.repo, commit, tmp);
    const bun = process.execPath;
    const installed = await run(
      [bun, "install", "--frozen-lockfile", "--production"],
      root,
      Bun.env,
    );
    if (installed !== 0) return installed;
    const cli = join(root, "packages/installer/src/cli.ts");
    // From where the user ran it, so that paths they give still mean what they meant.
    return await run([bun, cli, ...args], resolve("."), {
      ...Bun.env,
      SLOCK_COMMIT: commit.slice(0, 7),
      SLOCK_REF: origin.ref,
      SLOCK_REPO: origin.repo,
    });
  } finally {
    await rm(tmp, { force: true, recursive: true });
  }
}

if (import.meta.main)
  process.exitCode = await main().catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    return 1;
  });
