import { describe, expect, test } from "bun:test";
import { systemEnv } from "@slock/core";
import {
  connectMac,
  notifyCommand,
} from "../../../../packages/plugins/src/desktop/server/platform/macos/shell";
import { runCommand } from "../../../../packages/plugins/src/desktop/server/platform/platform";
import { connectWindows } from "../../../../packages/plugins/src/desktop/server/platform/windows/shell";
import { splitSecrets, systemVault } from "../../../../packages/plugins/src/desktop/server/session";

// These touch the real system, so each runs only on its own one, and the keyring only on CI.
const CI = !!Bun.env.CI;
const icon = new URL("../../../../packages/installer/public/icon-maskable.png", import.meta.url);
const actions = { activate: () => {}, quit: () => {} };
const notice = { body: 'it works ✓ "quoted" -x', title: "slock test", url: undefined };

test.skipIf(!CI || process.platform === "linux")(
  "keeps a long session in the keyring",
  async () => {
    const secrets = splitSecrets(systemVault("app.slock.Test"));
    const long = JSON.stringify({ muted: Array.from({ length: 500 }, (_, i) => `C${i}`), x: "é" });
    await secrets.set(long);
    expect(await secrets.get()).toBe(long);
    await secrets.delete();
    expect(await secrets.get()).toBeNull();
  },
);

describe.skipIf(process.platform !== "win32")("Windows", () => {
  test("puts an icon in the tray and shows a notification from it", async () => {
    const shell = await connectWindows(actions, Bun.fileURLToPath(icon), systemEnv);
    expect(shell.trayShown()).toBe(true);
    await shell.notify?.(notice);
    shell.close();
  });
});

describe.skipIf(process.platform !== "darwin")("macOS", () => {
  test("puts an icon in the menu bar", async () => {
    const shell = await connectMac(actions, Bun.fileURLToPath(icon), () => Promise.resolve());
    for (let tries = 0; tries < 100 && !shell.trayShown(); tries++) await Bun.sleep(100);
    expect(shell.trayShown()).toBe(true);
    shell.close();
  });

  test("shows a notification", async () => {
    expect(await runCommand(notifyCommand(notice))).toBe(0);
  });
});
