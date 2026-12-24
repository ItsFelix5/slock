import { mkdir, rm } from "node:fs/promises";
import { join } from "node:path";

// The two .desktop files: the app menu entry and, only if asked for, the login entry.
export type EntryPaths = { autostart: string; launcher: string };

export function entryPaths(env: Record<string, string | undefined>): EntryPaths {
  const home = env.HOME ?? "";
  const config = env.XDG_CONFIG_HOME || join(home, ".config");
  const data = env.XDG_DATA_HOME || join(home, ".local/share");
  return {
    autostart: join(config, "autostart/slock.desktop"),
    launcher: join(data, "applications/slock.desktop"),
  };
}

const quote = (arg: string) => `"${arg.replace(/["`$\\]/g, "\\$&").replaceAll("%", "%%")}"`;

export function desktopEntry(command: string[], icon: string | undefined): string {
  return [
    "[Desktop Entry]",
    "Type=Application",
    "Name=Slock",
    `Exec=${command.map(quote).join(" ")}`,
    ...(icon ? [`Icon=${icon}`] : []),
    "Terminal=false",
    "Categories=Network;Chat;",
    "",
  ].join("\n");
}

export async function writeEntry(path: string, contents: string | undefined) {
  if (contents === undefined) return rm(path, { force: true });
  await mkdir(join(path, ".."), { recursive: true });
  await Bun.write(path, contents);
}

// A compiled build is its own program. Otherwise Bun has to be told which script to run.
export function selfCommand(execPath: string, main: string): string[] {
  return main.startsWith("/$bunfs/") ? [execPath] : [execPath, main];
}
