// Runs the built app for real: install, launch, open a slack:// link through the system,
// uninstall. It changes the user's login items and link handlers, so it is for CI only.
// Usage: bun test/plugins/desktop/smoke/smoke.ts <instance dir>
import { existsSync } from "node:fs";
import { join, resolve } from "node:path";

if (!Bun.env.CI) throw new Error("this changes system settings, run it on a throwaway machine");

const windows = process.platform === "win32";
const mac = process.platform === "darwin";
const dir = resolve(Bun.argv[2] ?? "dist");
const binary = join(dir, windows ? "slock.exe" : "slock");
const PORT = 5175;
const LINK = "slack://channel?team=T0000000001&id=C0000000001";

const home = Bun.env.HOME ?? "";
const artifacts = windows
  ? [join(Bun.env.APPDATA ?? "", "Microsoft/Windows/Start Menu/Programs/Slock.lnk")]
  : mac
    ? [join(home, "Applications/Slock.app")]
    : [join(home, ".local/share/applications/slock.desktop")];

function check(ok: unknown, what: string) {
  if (!ok) throw new Error(`failed: ${what}`);
  console.log(`ok: ${what}`);
}

async function output(command: string[]) {
  const child = Bun.spawn(command, { stderr: "pipe", stdout: "pipe" });
  const [out, err] = await Promise.all([
    new Response(child.stdout).text(),
    new Response(child.stderr).text(),
  ]);
  return { code: await child.exited, text: `${out}${err}` };
}

const probe = () =>
  fetch(`http://127.0.0.1:${PORT}/api/desktop/open`, {
    body: JSON.stringify({ open: false }),
    headers: { "content-type": "application/json", host: `slock.localhost:${PORT}` },
    method: "POST",
  })
    .then((res) => res.json() as Promise<{ tray: boolean; window: boolean }>)
    .catch(() => undefined);

async function until(what: string, ready: () => unknown, seconds = 60) {
  for (let tries = 0; tries < seconds * 4; tries++) {
    if (await ready()) return check(true, what);
    await Bun.sleep(250);
  }
  check(false, what);
}

const openLink = windows
  ? ["powershell.exe", "-NoProfile", "-Command", `Start-Process '${LINK}'`]
  : mac
    ? ["open", LINK]
    : ["xdg-open", LINK];

const installed = await output([binary, "--install", "--slack-links"]);
console.log(installed.text);
check(installed.code === 0, "install");
for (const path of artifacts) check(existsSync(path), `wrote ${path}`);
if (windows) {
  const key = await output([
    "reg",
    "query",
    "HKCU\\Software\\Classes\\slack\\shell\\open\\command",
  ]);
  console.log(key.text);
  check(key.text.includes(binary), "registered slack://");
}

let log = "";
const app = Bun.spawn([binary, "--app"], { stderr: "pipe", stdout: "pipe" });
for (const stream of [app.stdout, app.stderr]) {
  void (async () => {
    for await (const chunk of stream) log += new TextDecoder().decode(chunk);
  })();
}

try {
  await until("the app answers", probe);
  await until("a browser window connected", async () => (await probe())?.window);
  if (windows || mac) check((await probe())?.tray, "the tray icon is shown");

  const second = await output([binary, "--app"]);
  check(second.code === 0, "a second start hands over and exits");
  await until("the running app heard it", () => log.includes("asked for a window"), 10);

  const opened = await output(openLink);
  console.log(opened.text);
  await until("a slack:// link reached the running app", () =>
    log.includes("asked to open a link"),
  );

  await Bun.sleep(3000);
  check(log.split("opening a window").length === 2, "only ever one window");
  if (windows || mac) {
    const rss = windows
      ? await output(["tasklist", "/FI", `PID eq ${app.pid}`])
      : await output(["ps", "-o", "rss=", "-p", String(app.pid)]);
    console.log(`memory: ${rss.text.trim()}`);
  } else console.log("(no tray host on a headless Linux runner)");
} finally {
  console.log(`--- app output ---\n${log}`);
  app.kill();
  await app.exited;
}

const removed = await output([binary, "--uninstall"]);
check(removed.code === 0, "uninstall");
for (const path of artifacts) check(!existsSync(path), `removed ${path}`);
process.exit(0);
