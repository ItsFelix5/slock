import type { Env } from "@slock/core";

// Everything about the app that differs between Linux, macOS and Windows.
export type Notice = { body: string; title: string; url: string | undefined };

export type Shell = {
  // Missing when nothing on this machine can show them.
  notify: ((notice: Notice) => Promise<void>) | undefined;
  // True while there is an icon to quit the app from.
  trayShown: () => boolean;
  // Marks the icon, for notifications that came while no window was open.
  unread: (on: boolean) => void;
  close: () => void;
};

export type ShellActions = {
  // A click on the tray icon, or on the notification about that address.
  activate: (url?: string) => void;
  quit: () => void;
};

export type Platform = {
  autostart: { enabled: () => Promise<boolean>; set: (on: boolean) => Promise<void> };
  // Chromium browsers that can show an app window, best first, as names or full paths.
  browsers: string[];
  // Opens an address in whatever handles it, for when there is no such browser.
  fallback: (url: string) => string[] | undefined;
  // web+slock: is always taken, slack: only when the user wants it over the official app.
  install: (slackLinks: boolean) => Promise<void>;
  uninstall: () => Promise<void>;
  // Best effort: brings the open window in front of the others.
  raise: () => Promise<void>;
  // Best effort: closes it, which the page cannot do itself once it has navigated.
  close: () => Promise<void>;
  connect: (actions: ShellActions) => Promise<Shell>;
};

export type Run = (command: string[], env?: Record<string, string>) => Promise<number>;

export type PlatformOptions = {
  env: Record<string, string | undefined>;
  // How to start this app again.
  self: string[];
  icon: string | undefined;
  // The browser asked for with --browser.
  browser: string | undefined;
  run: Run;
  clock: Pick<Env, "clearInterval" | "setInterval" | "setTimeout">;
};

export const schemesFor = (slackLinks: boolean) =>
  slackLinks ? ["slack", "web+slock"] : ["web+slock"];

// The exit code, or -1 when the program is not there at all.
export const runCommand: Run = async (command, env) => {
  try {
    const child = Bun.spawn(command, {
      env: env ? { ...process.env, ...env } : process.env,
      stderr: "inherit",
      stdin: "ignore",
      stdout: "ignore",
      windowsHide: true,
    });
    return await child.exited;
  } catch {
    return -1;
  }
};

// A compiled build is its own program. Otherwise Bun has to be told which script to run.
export function selfCommand(execPath: string, main: string): string[] {
  return main.includes("$bunfs") || main.includes("~BUN") ? [execPath] : [execPath, main];
}
