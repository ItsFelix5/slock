import { existsSync } from "node:fs";
import { basename, dirname } from "node:path";
import {
  type Platform,
  type PlatformOptions,
  type Shell,
  type ShellActions,
  schemesFor,
} from "../platform";
import { connectSession } from "./dbus/bus";
import { desktopEntry, entryPaths, writeEntry } from "./entries";
import { createNotifier } from "./notify";
import { createTray } from "./tray/sni";

const BROWSERS = [
  "google-chrome-stable",
  "google-chrome",
  "chromium",
  "chromium-browser",
  "brave-browser",
  "brave",
  "helium",
  "ungoogled-chromium",
  "microsoft-edge-stable",
  "vivaldi",
];

async function connect({ activate, quit }: ShellActions): Promise<Shell> {
  const bus = await connectSession().catch((error) => {
    console.error("no session bus, so no tray or background notifications", error);
  });
  if (!bus) return { close: () => {}, notify: undefined, trayShown: () => false, unread: () => {} };
  const notify = await createNotifier(bus, activate).catch(() => undefined);
  const tray = await createTray(bus, { open: () => activate(), quit }).catch(() => undefined);
  return {
    close: bus.close,
    notify,
    trayShown: () => !!tray?.shown(),
    unread: (on) => tray?.unread(on),
  };
}

export function linuxPlatform({ env, icon, run, self }: PlatformOptions): Platform {
  const paths = entryPaths(env);
  const wmctrl = async (action: string) => {
    if (env.DISPLAY && !env.WAYLAND_DISPLAY) await run(["wmctrl", "-x", action, "slock.localhost"]);
  };
  return {
    autostart: {
      enabled: () => Promise.resolve(existsSync(paths.autostart)),
      set: (on) =>
        writeEntry(paths.autostart, on ? desktopEntry([...self, "--background"], icon) : undefined),
    },
    browsers: BROWSERS,
    connect,
    fallback: (url) => ["xdg-open", url],
    async install(slackLinks) {
      const schemes = schemesFor(slackLinks);
      await writeEntry(paths.launcher, desktopEntry([...self, "--app"], icon, { schemes }));
      const name = basename(paths.launcher);
      await run(["update-desktop-database", dirname(paths.launcher)]);
      for (const scheme of schemes)
        await run(["xdg-mime", "default", name, `x-scheme-handler/${scheme}`]);
    },
    async uninstall() {
      await writeEntry(paths.launcher, undefined);
      await writeEntry(paths.autostart, undefined);
    },
    // Only X11 lets another program touch a window. On Wayland the page asks for a click instead.
    raise: () => wmctrl("-a"),
    close: () => wmctrl("-c"),
  };
}
