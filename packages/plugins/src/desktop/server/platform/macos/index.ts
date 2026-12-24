import { existsSync } from "node:fs";
import { mkdir, rm } from "node:fs/promises";
import { dirname, join } from "node:path";
import type { Platform, PlatformOptions } from "../platform";
import { BUNDLE_ID, installBundle, launchAgent, removeBundle } from "./bundle";
import { connectMac, notifyCommand } from "./shell";

const APPS = ["Google Chrome", "Chromium", "Brave Browser", "Microsoft Edge", "Vivaldi", "Helium"];

const executable = (root: string, name: string) => join(root, `${name}.app/Contents/MacOS/${name}`);

// Brings the window showing the app to the front of its own browser.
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
  "end run",
];

export function macPlatform(options: PlatformOptions): Platform {
  const { browser, env, icon, run, self } = options;
  const home = env.HOME ?? "";
  const bundle = join(home, "Applications/Slock.app");
  const agent = join(home, `Library/LaunchAgents/${BUNDLE_ID}.plist`);
  const browsers = APPS.flatMap((name) => [
    executable("/Applications", name),
    executable(join(home, "Applications"), name),
  ]);
  const running = () =>
    APPS.find((name) =>
      [browser, ...browsers].some(
        (path) => path?.endsWith(`/${name}.app/Contents/MacOS/${name}`) && existsSync(path),
      ),
    );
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
    async raise() {
      const app = running();
      if (!app) return;
      const script = raiseScript(app).flatMap((line) => ["-e", line]);
      const code = await run(["/usr/bin/osascript", ...script, "http://slock.localhost:"]);
      // Without permission to script the browser, bringing the browser forward is what is left.
      if (code !== 0) await run(["/usr/bin/open", "-a", app]);
    },
  };
}
