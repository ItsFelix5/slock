import { existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { isAbsolute, join } from "node:path";
import type { Setup } from "@slock/core";
import { createGateway } from "@slock/plugins/realtime/server/api";
import { createGuard } from "./guard";
import { handOff } from "./handoff";
import { createLifecycle } from "./lifecycle";
import { createListener, launchUrl } from "./listener";
import { windowMarker } from "./marker";
import { type Options, parseOptions } from "./options";
import { createPlatform } from "./platform/create";
import { type Platform, runCommand, selfCommand } from "./platform/platform";
import { desktopRoutes } from "./routes";
import { createSessionStore, keyring } from "./session";
import { createOpener, spawnDetached } from "./window";

// The page retries every second while the app is away, so this covers a window from the last run.
const RECONNECT_MS = 2500;

const which = (name: string) =>
  isAbsolute(name) ? (existsSync(name) ? name : null) : Bun.which(name);

function platformFor(ctx: Parameters<Setup>[0], browser: string | undefined) {
  const { clientDir } = ctx.get("instance");
  return createPlatform({
    browser,
    clock: ctx.get("env"),
    env: Bun.env,
    icon: clientDir && join(clientDir, "public/icon-maskable.png"),
    run: runCommand,
    self: selfCommand(process.execPath, Bun.main),
  });
}

async function start(ctx: Parameters<Setup>[0], options: Options, platform: Platform) {
  const env = ctx.get("env");
  const { port } = ctx.get("instance");
  const ask = { open: !options.background, url: options.link };
  const running = await handOff(env.fetch, port, ask);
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
  const shell = await platform.connect({
    activate: (url) => show(url),
    quit: () => process.exit(0),
  });

  const listener = createListener({
    env,
    gateway: createGateway(env, ctx.use("realtime.event"), ctx.use("realtime.trim")),
    notify: (notice) => {
      void shell.notify?.(notice).catch((error) => console.error("notification failed", error));
    },
  });
  const lifecycle = createLifecycle({
    env,
    exit: () => process.exit(0),
    launch: (url) => {
      console.log("opening a window");
      openUrl(launchUrl(origin, url));
    },
    listen: () => {
      const current = session.current();
      if (shell.notify && current) listener.start(current);
    },
    raise: () =>
      void platform.raise().catch((error) => console.error("could not raise the window", error)),
    remember: (isOpen) => marker.set(isOpen),
    staysAlive: () => options.background || shell.trayShown(),
    stopListening: listener.stop,
  });
  show = lifecycle.open;
  // Linux shares /tmp between users, the others give each their own.
  const marker = windowMarker(
    Bun.env.XDG_RUNTIME_DIR ?? (process.platform === "linux" ? undefined : tmpdir()),
    port,
  );
  const signOut = async () => {
    listener.stop();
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
      state: () => ({ tray: shell.trayShown(), window: lifecycle.hasWindow() }),
      pageReady: lifecycle.ready,
      session,
    }),
  );
  ctx.add("ws", { close: lifecycle.closed, open: lifecycle.opened });
  await session.restore().catch((error) => console.error("could not read the keyring", error));
  ctx.onCleanup(() => {
    lifecycle.cancel();
    listener.stop();
    shell.close();
  });
}

const setup: Setup = async (ctx) => {
  const options = parseOptions(Bun.argv.slice(2), Bun.env);
  if (!options) return;
  const platform = platformFor(ctx, options.browser);
  if (options.action === "run") return start(ctx, options, platform);
  await platform[options.action]();
  console.log(options.action === "install" ? "added to the app menu" : "removed");
  process.exit(0);
};

export default setup;
