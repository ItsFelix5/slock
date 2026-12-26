import { existsSync } from "node:fs";
import { join } from "node:path";
import type { Platform, PlatformOptions } from "../platform";
import { autostart, install, uninstall } from "./install";
import { closeWindow, raiseWindow } from "./raise";
import { connectWindows } from "./shell";

const BROWSERS = [
  "Google/Chrome/Application/chrome.exe",
  "Microsoft/Edge/Application/msedge.exe",
  "BraveSoftware/Brave-Browser/Application/brave.exe",
  "Chromium/Application/chrome.exe",
  "Vivaldi/Application/vivaldi.exe",
];

export function windowsPlatform(options: PlatformOptions): Platform {
  const { env, icon } = options;
  const roots = [env.ProgramFiles, env["ProgramFiles(x86)"], env.LOCALAPPDATA].filter(
    (root) => root !== undefined,
  );
  return {
    autostart: autostart(options),
    browsers: BROWSERS.flatMap((path) => roots.map((root) => join(root, path))),
    connect: (actions) =>
      connectWindows(actions, icon && existsSync(icon) ? icon : undefined, options.clock),
    // Not through cmd, which would read an & in the address as its own.
    fallback: (url) => ["rundll32.exe", "url.dll,FileProtocolHandler", url],
    install: (slackLinks) => install(options, slackLinks),
    raise: () => Promise.resolve(void raiseWindow()),
    close: () => Promise.resolve(void closeWindow()),
    uninstall: () => uninstall(options),
  };
}
