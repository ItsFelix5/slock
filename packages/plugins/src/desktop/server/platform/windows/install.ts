import { mkdir, rm } from "node:fs/promises";
import { dirname, join } from "node:path";
import { pngToIco } from "../icon";
import { type PlatformOptions, type Run, schemesFor } from "../platform";

const RUN_KEY = "HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Run";
const RUN_VALUE = "Slock";
const classKey = (scheme: string) => `HKCU\\Software\\Classes\\${scheme}`;

const quote = (part: string) => `"${part}"`;

// A compiled build is a console program. conhost --headless starts it without showing one.
const hidden = (self: string[], args: string[]) => ["--headless", ...self.map(quote), ...args];

const commandLine = (self: string[], args: string[]) =>
  ["conhost.exe", ...hidden(self, args)].join(" ");

export function installPaths(env: Record<string, string | undefined>) {
  return {
    icon: join(env.LOCALAPPDATA ?? "", "slock/slock.ico"),
    shortcut: join(env.APPDATA ?? "", "Microsoft/Windows/Start Menu/Programs/Slock.lnk"),
  };
}

// Values travel in the environment, so no path is ever read as part of the script.
const SHORTCUT_SCRIPT = [
  "$link = (New-Object -ComObject WScript.Shell).CreateShortcut($env:SLOCK_LINK)",
  "$link.TargetPath = 'conhost.exe'",
  "$link.Arguments = $env:SLOCK_ARGS",
  "if ($env:SLOCK_ICON) { $link.IconLocation = $env:SLOCK_ICON }",
  "$link.Save()",
].join("; ");

function mustRun(run: Run) {
  return async (command: string[], env?: Record<string, string>) => {
    if ((await run(command, env)) !== 0) throw new Error(`${command[0]} failed`);
  };
}

// The link comes after `--`, where nothing in it can be mistaken for a flag.
export const protocolCommand = (self: string[]) => commandLine(self, ["--app", "--", '"%1"']);

// Another app may have taken the scheme since, and that registration is not ours to remove.
async function release({ run, self }: PlatformOptions, scheme: string) {
  const command = `${classKey(scheme)}\\shell\\open\\command`;
  if ((await run(["reg", "query", command, "/f", self[0] ?? "", "/d"])) === 0)
    await run(["reg", "delete", classKey(scheme), "/f"]);
}

export async function install(options: PlatformOptions, slackLinks: boolean) {
  const { env, icon, run, self } = options;
  const paths = installPaths(env);
  const must = mustRun(run);
  if (icon) {
    await mkdir(dirname(paths.icon), { recursive: true });
    await Bun.write(paths.icon, pngToIco(await Bun.file(icon).bytes()));
  }
  await mkdir(dirname(paths.shortcut), { recursive: true });
  await must(["powershell.exe", "-NoProfile", "-NonInteractive", "-Command", SHORTCUT_SCRIPT], {
    SLOCK_ARGS: hidden(self, ["--app"]).join(" "),
    SLOCK_ICON: icon ? paths.icon : "",
    SLOCK_LINK: paths.shortcut,
  });
  const set = (key: string, value: string, name?: string) =>
    must(["reg", "add", key, ...(name === undefined ? ["/ve"] : ["/v", name]), "/d", value, "/f"]);
  if (!slackLinks) await release(options, "slack");
  for (const scheme of schemesFor(slackLinks)) {
    await set(classKey(scheme), `URL:${scheme}`);
    await set(classKey(scheme), "", "URL Protocol");
    if (icon) await set(`${classKey(scheme)}\\DefaultIcon`, paths.icon);
    await set(`${classKey(scheme)}\\shell\\open\\command`, protocolCommand(self));
  }
}

export async function uninstall(options: PlatformOptions) {
  const { env, run } = options;
  const paths = installPaths(env);
  await rm(paths.shortcut, { force: true });
  await rm(paths.icon, { force: true });
  await run(["reg", "delete", RUN_KEY, "/v", RUN_VALUE, "/f"]);
  for (const scheme of schemesFor(true)) await release(options, scheme);
}

export function autostart({ run, self }: PlatformOptions) {
  return {
    enabled: async () => (await run(["reg", "query", RUN_KEY, "/v", RUN_VALUE])) === 0,
    async set(on: boolean) {
      const code = await run(
        on
          ? [
              "reg",
              "add",
              RUN_KEY,
              "/v",
              RUN_VALUE,
              "/d",
              commandLine(self, ["--background"]),
              "/f",
            ]
          : ["reg", "delete", RUN_KEY, "/v", RUN_VALUE, "/f"],
      );
      // Deleting a value that is not there is already the wanted result.
      if (on && code !== 0) throw new Error("could not write the Run key");
    },
  };
}
