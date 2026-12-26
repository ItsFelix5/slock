import { expect, test } from "bun:test";
import { existsSync } from "node:fs";
import { copyFile, mkdir, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { recover, retire } from "../../packages/installer/src/apply";

// The app can be running from the version being replaced, which Windows will not delete.
test("never puts a replaced version back, even while it is still running", async () => {
  const root = await mkdtemp(join(tmpdir(), "slock-retire-"));
  const previous = join(root, ".previous");
  await mkdir(previous);
  const program = join(previous, process.platform === "win32" ? "old.exe" : "old");
  await copyFile(process.execPath, program);
  const running = Bun.spawn([program, "-e", "await Bun.sleep(30000)"], { stdout: "ignore" });
  await Bun.write(join(root, "server.js"), "new");
  await Bun.write(join(previous, "server.js"), "old");

  await retire(root);
  await recover(root);

  expect(await Bun.file(join(root, "server.js")).text()).toBe("new");
  expect(existsSync(previous)).toBe(false);
  running.kill();
  await running.exited;
  await rm(root, { force: true, recursive: true });
});
