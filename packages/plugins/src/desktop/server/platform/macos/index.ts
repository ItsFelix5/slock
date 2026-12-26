import { existsSync } from "node:fs";
import { mkdir, rm } from "node:fs/promises";
import { dirname, join } from "node:path";
import type { Platform, PlatformOptions, Run } from "../platform";
import { BUNDLE_ID, installBundle, launchAgent, removeBundle } from "./bundle";
import { connectMac, notifyCommand } from "./shell";

const APPS = ["Google Chrome", "Chromium", "Brave Browser", "Microsoft Edge", "Vivaldi", "Helium"];

const executable = (root: string, name: string) => join(root, `${name}.app/Contents/MacOS/${name}`);

const ORIGIN = "http://slock.localhost:";

// Acts on the window showing the app, and fails if this browser has none.
export const windowScript = (app: string, action: string[]) => [
  "on run argv",
  // The first time, macOS asks for permission. Do not hang on the answer.
  "with timeout of 10 seconds",
  `tell application "${app}"`,
  "repeat with w in windows",
  "if URL of active tab of w starts with (item 1 of argv) then",
  ...action,
  "return",
  "end if",
  "end repeat",
  "end tell",
  "end timeout",
  'error "no window here"',
  "end run",
];

const RAISE = ["set index of w to 1", "activate"];
const CLOSE = ["close w"];

// Which browser holds the window is not known, so each running one is asked, the chosen one
// first. Only running ones, because talking to the others would start them.
async function onWindow(run: Run, apps: string[], action: string[]) {
  const running: string[] = [];
  for (const app of apps) {
    if ((await run(["/usr/bin/pgrep", "-x", app])) !== 0) continue;
    const script = windowScript(app, action).flatMap((line) => ["-e", line]);
    if ((await run(["/usr/bin/osascript", ...script, ORIGIN])) === 0) return;
    running.push(app);
  }
  return running[0];
}

export async function raiseApp(run: Run, apps: string[]) {
  // Without permission to script a browser, bringing it forward is what is left.
  const fallback = await onWindow(run, apps, RAISE);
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
    install: (slackLinks) => installBundle(bundle, options, slackLinks),
    async uninstall() {
      await rm(agent, { force: true });
      await removeBundle(bundle, run);
    },
    raise: () => raiseApp(run, installed()),
    close: async () => void (await onWindow(run, installed(), CLOSE)),
  };
}
