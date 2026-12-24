import { existsSync } from "node:fs";
import { join } from "node:path";
import type { Setup } from "@slock/core";
import { createGateway } from "@slock/plugins/realtime/server/api";
import { type Bus, connectSession } from "./dbus/bus";
import { desktopEntry, entryPaths, selfCommand, writeEntry } from "./entries";
import { createGuard } from "./guard";
import { createLifecycle } from "./lifecycle";
import { createListener } from "./listener";
import { createNotifier } from "./notify";
import { type Options, parseOptions } from "./options";
import { desktopRoutes } from "./routes";
import { createSessionStore, keyring } from "./session";
import { createTray } from "./tray/sni";
import { createOpener, spawnDetached } from "./window";

const NAME = "app.slock.Desktop";
const PATH = "/app/slock";
const REOPEN_MS = 1500;

// Starting the app twice just asks the first one for a window.
async function claim(bus: Bus, open: () => void): Promise<boolean> {
  bus.export(PATH, {
    methods: {
      Open: {
        in: "",
        out: "",
        run: () => {
          open();
          return [];
        },
      },
    },
    name: NAME,
    properties: {},
    signals: {},
  });
  if (await bus.requestName(NAME)) return true;
  await bus.call(NAME, PATH, NAME, "Open");
  return false;
}

function entries(clientDir: string | undefined) {
  const paths = entryPaths(Bun.env);
  const icon = clientDir && join(clientDir, "public/icon-maskable.png");
  const entry = (flag: string) =>
    desktopEntry([...selfCommand(process.execPath, Bun.main), flag], icon);
  return {
    autostart: {
      enabled: async () => existsSync(paths.autostart),
      set: (on: boolean) => writeEntry(paths.autostart, on ? entry("--background") : undefined),
    },
    install: () => writeEntry(paths.launcher, entry("--app")),
    async uninstall() {
      await writeEntry(paths.launcher, undefined);
      await writeEntry(paths.autostart, undefined);
    },
  };
}

async function start(ctx: Parameters<Setup>[0], options: Options) {
  const env = ctx.get("env");
  const files = entries(ctx.get("instance").clientDir);
  const session = createSessionStore(keyring);
  let port = 0;
  let openedAt = 0;
  const origin = () => `http://slock.localhost:${port}`;
  const openUrl = createOpener({
    chosen: options.browser,
    launch: spawnDetached,
    which: Bun.which,
  });
  const open = () => {
    if (env.now() - openedAt < REOPEN_MS) return;
    openedAt = env.now();
    openUrl(origin());
  };

  const bus = await connectSession().catch((error) => {
    console.error("no session bus, so no tray or background notifications", error);
  });
  if (bus && !(await claim(bus, open))) process.exit(0);
  const notify = bus && (await createNotifier(bus, openUrl).catch(() => undefined));
  const tray =
    bus && (await createTray(bus, { open, quit: () => process.exit(0) }).catch(() => undefined));

  const listener = createListener({
    env,
    gateway: createGateway(env, ctx.use("realtime.event"), ctx.use("realtime.trim")),
    notify: (notice) => {
      void notify?.(notice).catch((error) => console.error("notification failed", error));
    },
  });
  const listen = () => {
    const current = session.current();
    if (notify && current) listener.start(current, origin());
  };
  const lifecycle = createLifecycle({
    env,
    exit: () => process.exit(0),
    listen,
    staysAlive: () => options.background || !!tray?.shown(),
    stopListening: listener.stop,
  });
  const signOut = async () => {
    listener.stop();
    await session.forget().catch((error) => console.error("could not clear the keyring", error));
  };

  ctx.add("server.listener", {
    // Both loopback addresses, so nobody else can answer for slock.localhost on the other one.
    hostnames: ["127.0.0.1", "::1"],
    started: (bound) => {
      port = bound;
      if (!options.background) open();
      lifecycle.idle();
    },
  });
  ctx.add(
    "http",
    createGuard(() => port, signOut),
    { order: 1000 },
  );
  ctx.add("http", desktopRoutes({ autostart: files.autostart, session }));
  ctx.add("ws", { close: lifecycle.closed, open: lifecycle.opened });
  await session.restore().catch((error) => console.error("could not read the keyring", error));
  ctx.onCleanup(() => {
    lifecycle.cancel();
    listener.stop();
    bus?.close();
  });
}

const setup: Setup = async (ctx) => {
  const options = parseOptions(Bun.argv.slice(2), Bun.env);
  if (!options) return;
  if (options.action === "run") return start(ctx, options);
  await entries(ctx.get("instance").clientDir)[options.action]();
  console.log(options.action === "install" ? "added to the app menu" : "removed");
  process.exit(0);
};

export default setup;
