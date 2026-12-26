import { expect, test } from "bun:test";
import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  iconPng,
  pngToIcns,
  pngToIco,
} from "../../../../packages/plugins/src/desktop/server/platform/icon";
import {
  raiseApp,
  windowScript,
} from "../../../../packages/plugins/src/desktop/server/platform/macos";
import {
  appletScript,
  launchAgent,
} from "../../../../packages/plugins/src/desktop/server/platform/macos/bundle";
import {
  install,
  protocolCommand,
  uninstall,
} from "../../../../packages/plugins/src/desktop/server/platform/windows/install";
import { balloonData } from "../../../../packages/plugins/src/desktop/server/platform/windows/notifyData";
import { createFakeEnv } from "../../../support/core";

test("wraps a PNG in the icon formats Windows and macOS read", () => {
  const png = Uint8Array.from([137, 80, 78, 71]);
  const ico = Buffer.from(pngToIco(png));
  expect([ico.readUInt16LE(2), ico.readUInt16LE(4), ico.readUInt32LE(14)]).toEqual([1, 1, 4]);
  expect([...ico.subarray(ico.readUInt32LE(18))]).toEqual([...png]);
  const icns = Buffer.from(pngToIcns(png));
  expect(icns.toString("ascii", 0, 4)).toBe("icns");
  expect(icns.readUInt32BE(4)).toBe(icns.length);
});

test("lays out a balloon the way Windows reads it, cutting long text", () => {
  const data = balloonData(42, "t".repeat(100), "");
  expect(data.length).toBe(976);
  expect(data.readBigUInt64LE(8)).toBe(42n);
  expect(data.toString("utf16le", 820, 948)).toBe(`${"t".repeat(63)}\0`);
  expect(data.toString("utf16le", 304, 308)).toBe(" \0");
});

async function windows() {
  const root = await mkdtemp(join(tmpdir(), "slock-win-"));
  const ran: string[][] = [];
  const options = {
    browser: undefined,
    clock: createFakeEnv(),
    env: { APPDATA: join(root, "roaming"), LOCALAPPDATA: join(root, "local") },
    icon: undefined,
    run: (command: string[]) => {
      ran.push(command);
      return Promise.resolve(0);
    },
    self: ["C:\\Program Files\\slock\\slock.exe"],
  };
  return { options, ran };
}

test("registers slack:// on Windows with the link after the flags", async () => {
  const { options, ran } = await windows();
  await install(options, true);
  const command = protocolCommand(options.self);
  expect(command).toBe(
    'conhost.exe --headless "C:\\Program Files\\slock\\slock.exe" --app -- "%1"',
  );
  expect(ran).toContainEqual([
    "reg",
    "add",
    "HKCU\\Software\\Classes\\slack\\shell\\open\\command",
    "/ve",
    "/d",
    command,
    "/f",
  ]);
});

test("only takes slack:// when asked to, and hands it back otherwise", async () => {
  const { options, ran } = await windows();
  await install(options, false);
  const slack = "HKCU\\Software\\Classes\\slack";
  expect(ran.filter((part) => part[1] === "add" && part[2]?.startsWith(`${slack}\\`))).toEqual([]);
  // The query for our own path succeeds here, so the old claim is removed.
  expect(ran).toContainEqual(["reg", "delete", slack, "/f"]);
});

test("leaves a slack:// registration that is no longer ours", async () => {
  const { options, ran } = await windows();
  // Every command fails, the query for our own path among them.
  await uninstall({
    ...options,
    run: (command) => {
      ran.push(command);
      return Promise.resolve(1);
    },
  });
  const deleted = ran.filter((part) => part[1] === "delete" && part[2]?.includes("Classes"));
  expect(deleted).toEqual([]);
});

test("keeps a link on macOS from being read as shell text", () => {
  const script = appletScript(['/Apps/a "b"/slock']).join("\n");
  expect(script).toContain(
    'quoted form of "/Apps/a \\"b\\"/slock" & " --app -- " & quoted form of link',
  );
  expect(launchAgent(["/a<b", "--background"])).toContain("<string>/a&lt;b</string>");
});

test("asks each running browser for the window, and brings one forward if none answers", async () => {
  const ran: string[] = [];
  const running = new Set(["Chromium", "Brave Browser"]);
  const run = (command: string[]) => {
    const app = command.at(-1) ?? "";
    ran.push(command[0]?.endsWith("osascript") ? "script" : command.slice(1).join(" "));
    return Promise.resolve(command[0]?.endsWith("pgrep") && running.has(app) ? 0 : 1);
  };
  await raiseApp(run, ["Google Chrome", "Chromium", "Brave Browser"]);
  expect(ran).toEqual([
    "-x Google Chrome",
    "-x Chromium",
    "script",
    "-x Brave Browser",
    "script",
    "-a Chromium",
  ]);
});

test("closes the app's window and no other", () => {
  const script = windowScript("Chromium", ["close w"]);
  expect(script.indexOf("close w")).toBeGreaterThan(
    script.indexOf("if URL of active tab of w starts with (item 1 of argv) then"),
  );
});

test("draws the missed-something icon as a PNG", () => {
  const png = Buffer.from(iconPng(32, true));
  expect(png.subarray(1, 4).toString()).toBe("PNG");
  expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([32, 32]);
  expect(png.equals(Buffer.from(iconPng(32)))).toBe(false);
});
