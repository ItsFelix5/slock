import { existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { isAbsolute, join } from "node:path";
import type { Setup } from "@slock/core";
import { createGateway } from "@slock/plugins/realtime/server/api";
import type { Credentials } from "@slock/plugins/slack/server/api/auth";
import { callSlack } from "@slock/plugins/slack/server/api/slackClient";
import { ask } from "./ask";
import { createGuard } from "./guard";
import { type Found, handOff } from "./handoff";
import { createLifecycle } from "./lifecycle";
import { createListener, launchUrl } from "./listener";
import { windowMarker } from "./marker";
import { type Options, parseOptions } from "./options";
import { createPlatform } from "./platform/create";
import { type Platform, runCommand, selfCommand } from "./platform/platform";
import { desktopRoutes } from "./routes";
import { createSessionStore, keyring } from "./session";
import { createOpener, spawnDetached } from "./window";

// The page retries while the app is away, so this covers a window from the last run.
const RECONNECT_MS = 1500;
// How long a notice about why the app is not starting needs the process for.
const NOTICE_MS = 8000;
// What Slack answers once a sign-in is no longer good.
const GONE = new Set(["account_inactive", "invalid_auth", "not_authed", "token_revoked"]);

async function signedOut(creds: Credentials) {
  const reply = await callSlack("auth.test", {}, creds);
  return !reply.ok && GONE.has(reply.error);
}

const which = (name: string) =>
  isAbsolute(name) ? (existsSync(name) ? name : null) : Bun.which(name);

function platformFor(ctx: Parameters<Setup>[0], browser: string | undefined, self: string[]) {
  const { clientDir } = ctx.get("instance");
  return createPlatform({
    browser,
    clock: ctx.get("env"),
    env: Bun.env,
    icon: clientDir && join(clientDir, "public/icon-maskable.png"),
    run: runCommand,
    self,
  });
}

// Ends this process if the app is already running, or cannot run at all.
async function claimPort(platform: Platform, port: number, ask: () => Promise<Found | undefined>) {
  let found = await ask();
  // Another build is leaving. Wait for the port it held.
  for (let tries = 0; found?.kind === "replaced" && tries < 30; tries++) {
    await Bun.sleep(100);
    found = await ask();
  }
  if (!found) return;
  if (found.kind === "running") return found;
  console.error(`port ${port} is used by another program`);
  const shell = await platform.connect({ activate: () => {}, quit: () => process.exit(1) });
  await shell.notify?.({
    body: `Another program is using port ${port}. Close it and open Slock again.`,
    title: "Slock can’t start",
    url: undefined,
  });
  await Bun.sleep(NOTICE_MS);
  process.exit(1);
}

async function start(
  ctx: Parameters<Setup>[0],
  options: Options,
  platform: Platform,
  build: number,
) {
  const env = ctx.get("env");
  const { port } = ctx.get("instance");
  const ask = { build, open: !options.background, url: options.link };
  const running = await claimPort(platform, port, () => handOff(env.fetch, port, ask));
  if (running) {
    // This process was started by the user, so it may raise a window where the running one may not.
    if (ask.open && running.window) {
      await Bun.sleep(300);
      await platform.raise();
    }
    process.exit(0);
  }

  const session = createSessionStore(keyring);
  const origin = `http://slock.localhost:${port}`;
  const openUrl = createOpener({
    browsers: options.browser ? [options.browser] : platform.browsers,
    fallback: platform.fallback,
    launch: spawnDetached,
    which,
  });
  // Asked for by the tray or a notification, which exist before the lifecycle does.
  let show: (url?: string) => void = () => {};
  let quit: () => void = () => process.exit(0);
  const shell = await platform.connect({
    activate: (url) => show(url),
    quit: () => quit(),
  });

  const listener = createListener({
    env,
    gateway: createGateway(env, ctx.use("realtime.event"), ctx.use("realtime.trim")),
    notify: (notice) => {
      shell.unread(true);
      void shell.notify?.(notice).catch((error) => console.error("notification failed", error));
    },
    signedOut,
  });
  const lifecycle = createLifecycle({
    env,
    exit: () => process.exit(0),
    close: () =>
      void platform.close().catch((error) => console.error("could not close the window", error)),
    launch: (url, view) => {
      console.log("opening a window");
      openUrl(launchUrl(origin, url, view));
    },
    listen: () => {
      const current = session.current();
      if (shell.notify && current) listener.start(current);
    },
    raise: () =>
      void platform.raise().catch((error) => console.error("could not raise the window", error)),
    remember: (isOpen) => marker.set(isOpen),
    staysAlive: () => options.background || session.staysSignedIn() || shell.trayShown(),
    stopListening: listener.stop,
  });
  show = lifecycle.open;
  quit = lifecycle.quit;
  // Linux shares /tmp between users, the others give each their own.
  const marker = windowMarker(
    Bun.env.XDG_RUNTIME_DIR ?? (process.platform === "linux" ? undefined : tmpdir()),
    port,
  );
  const signOut = async () => {
    listener.stop();
    lifecycle.viewed(undefined);
    await platform.autostart
      .set(false)
      .catch((error) => console.error("could not stop starting at login", error));
    await session.forget().catch((error) => console.error("could not clear the keyring", error));
  };

  ctx.add("server.listener", {
    // Both loopback addresses, so nobody else can answer for slock.localhost on the other one.
    hostnames: ["127.0.0.1", "::1"],
    started: () => {
      if (!options.background)
        env.setTimeout(() => lifecycle.open(options.link), marker.exists() ? RECONNECT_MS : 0);
      lifecycle.idle();
    },
  });
  ctx.add(
    "http",
    createGuard(() => port, signOut),
    { order: 1000 },
  );
  ctx.add(
    "http",
    desktopRoutes({
      asked: (url) => {
        console.log(url ? "asked to open a link" : "asked for a window");
        lifecycle.open(url);
      },
      autostart: platform.autostart,
      build,
      // The windows stay open, and carry on with the process that replaces this one.
      replaced: () => void env.setTimeout(() => process.exit(0), 200),
      state: () => ({ tray: shell.trayShown(), window: lifecycle.hasWindow() }),
      viewed: lifecycle.viewed,
      pageReady: lifecycle.ready,
      session,
    }),
  );
  ctx.add("ws", {
    close: lifecycle.closed,
    open(window) {
      shell.unread(false);
      lifecycle.opened(window);
    },
  });
  await session.restore().catch((error) => console.error("could not read the keyring", error));
  ctx.onCleanup(() => {
    lifecycle.cancel();
    listener.stop();
    shell.close();
  });
}

async function install(platform: Platform, wanted: boolean | undefined) {
  const slackLinks =
    wanted ??
    (await ask(
      "Open slack:// links in Slock instead of the official Slack app? Without this, signing in through your browser needs you to paste a link.",
    ));
  await platform.install(slackLinks);
  console.log("added to the app menu");
  console.log(
    slackLinks
      ? "slack:// links now open in Slock. --uninstall gives them back"
      : "slack:// links are left as they were. --install --slack-links takes them",
  );
}

const setup: Setup = async (ctx) => {
  const options = parseOptions(Bun.argv.slice(2), Bun.env);
  if (!options) return;
  const self = selfCommand(process.execPath, Bun.main);
  const platform = platformFor(ctx, options.browser, self);
  // The program's age, read before an update can replace the file.
  if (options.action === "run")
    return start(ctx, options, platform, Bun.file(self.at(-1) ?? process.execPath).lastModified);
  if (options.action === "install") await install(platform, options.slackLinks);
  else {
    await platform.uninstall();
    console.log("removed");
  }
  process.exit(0);
};

export default setup;
