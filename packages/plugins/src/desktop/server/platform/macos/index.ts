import { existsSync } from "node:fs";
import { mkdir, rm } from "node:fs/promises";
import { dirname, join } from "node:path";
import type { Platform, PlatformOptions, Run } from "../platform";
import { BUNDLE_ID, installBundle, launchAgent, removeBundle } from "./bundle";
import { connectMac, notifyCommand } from "./shell";

const APPS = ["Google Chrome", "Chromium", "Brave Browser", "Microsoft Edge", "Vivaldi", "Helium"];

const executable = (root: string, name: string) => join(root, `${name}.app/Contents/MacOS/${name}`);

// Brings the window showing the app to the front of its browser, and fails if it has none.
export const raiseScript = (app: string) => [
  "on run argv",
  // The first time, macOS asks for permission. Do not hang on the answer.
  "with timeout of 10 seconds",
  `tell application "${app}"`,
  "repeat with w in windows",
  "if URL of active tab of w starts with (item 1 of argv) then",
  "set index of w to 1",
  "activate",
  "return",
  "end if",
  "end repeat",
  "end tell",
  "end timeout",
  'error "no window here"',
  "end run",
];

// Which browser holds the window is not known, so each running one is asked, the chosen one
// first. Only running ones, because talking to the others would start them.
export async function raiseApp(run: Run, apps: string[]) {
  let fallback: string | undefined;
  for (const app of apps) {
    if ((await run(["/usr/bin/pgrep", "-x", app])) !== 0) continue;
    const script = raiseScript(app).flatMap((line) => ["-e", line]);
    if ((await run(["/usr/bin/osascript", ...script, "http://slock.localhost:"])) === 0) return;
    fallback ??= app;
  }
  // Without permission to script a browser, bringing it forward is what is left.
  if (fallback) await run(["/usr/bin/open", "-a", fallback]);
}

export function macPlatform(options: PlatformOptions): Platform {
  const { browser, env, icon, run, self } = options;
  const home = env.HOME ?? "";
  const bundle = join(home, "Applications/Slock.app");
  const agent = join(home, `Library/LaunchAgents/${BUNDLE_ID}.plist`);
  const browsers = APPS.flatMap((name) => [
    executable("/Applications", name),
    executable(join(home, "Applications"), name),
  ]);
  const installed = () =>
    APPS.filter((name) =>
      [browser, ...browsers].some(
        (path) => path?.endsWith(`/${name}.app/Contents/MacOS/${name}`) && existsSync(path),
      ),
    ).toSorted((a, b) => Number(!!browser?.includes(b)) - Number(!!browser?.includes(a)));
  return {
    autostart: {
      enabled: () => Promise.resolve(existsSync(agent)),
      async set(on) {
        if (!on) return rm(agent, { force: true });
        await mkdir(dirname(agent), { recursive: true });
        await Bun.write(agent, launchAgent([...self, "--background"]));
      },
    },
    browsers,
    connect: (actions) =>
      connectMac(actions, icon, async (notice) => {
        if ((await run(notifyCommand(notice))) !== 0) throw new Error("osascript failed");
      }),
    fallback: (url) => ["/usr/bin/open", url],
    install: () => installBundle(bundle, options),
    async uninstall() {
      await rm(agent, { force: true });
      await removeBundle(bundle, run);
    },
    raise: () => raiseApp(run, installed()),
  };
}
