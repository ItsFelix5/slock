import { mkdir, rm } from "node:fs/promises";
import { dirname, join } from "node:path";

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

// xdg-open falls back to reading Exec= itself and takes quotes literally, so only what needs
// them gets them.
const PLAIN_RE = /^[\w./:=+,@-]+$/;

function quote(arg: string) {
  if (PLAIN_RE.test(arg)) return arg;
  return `"${arg.replace(/["`$\\]/g, "\\$&").replaceAll("%", "%%")}"`;
}

// `link` makes this the handler for slack:// addresses, passed where no flag can follow them.
export function desktopEntry(
  command: string[],
  icon: string | undefined,
  { link = false } = {},
): string {
  const exec = [...command.map(quote), ...(link ? ["--", "%u"] : [])];
  return [
    "[Desktop Entry]",
    "Type=Application",
    "Name=Slock",
    `Exec=${exec.join(" ")}`,
    ...(icon ? [`Icon=${icon}`] : []),
    ...(link ? ["MimeType=x-scheme-handler/slack;x-scheme-handler/web+slock;"] : []),
    "Terminal=false",
    "Categories=Network;Chat;",
    "",
  ].join("\n");
}

export async function writeEntry(path: string, contents: string | undefined) {
  if (contents === undefined) return rm(path, { force: true });
  await mkdir(dirname(path), { recursive: true });
  await Bun.write(path, contents);
}
