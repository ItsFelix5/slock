import {
  Bus,
  sessionAddress,
} from "../../../../packages/plugins/src/desktop/server/platform/linux/dbus/bus";

export const hasDbus = !!Bun.which("dbus-daemon");

export async function startPrivateBus() {
  const daemon = Bun.spawn(["dbus-daemon", "--session", "--nofork", "--print-address"], {
    stderr: "ignore",
    stdout: "pipe",
  });
  const reader = daemon.stdout.getReader();
  const address = new TextDecoder().decode((await reader.read()).value).trim();
  const buses: Bus[] = [];
  return {
    address,
    async connect() {
      const uid = process.getuid?.() ?? 0;
      const bus = new Bus();
      await bus.open(sessionAddress(address, uid), uid);
      buses.push(bus);
      return bus;
    },
    stop() {
      for (const bus of buses) bus.close();
      daemon.kill();
    },
  };
}

// The panel that shows tray icons.
export async function fakeTrayHost(bus: Bus) {
  const items: string[] = [];
  bus.export("/StatusNotifierWatcher", {
    methods: {
      RegisterStatusNotifierItem: {
        in: "s",
        out: "",
        run: ([name]) => {
          items.push(String(name));
          return [];
        },
      },
    },
    name: "org.kde.StatusNotifierWatcher",
    properties: {},
    signals: {},
  });
  await bus.requestName("org.kde.StatusNotifierWatcher");
  return { items };
}

export async function fakeNotificationServer(bus: Bus) {
  const shown: unknown[][] = [];
  const PATH = "/org/freedesktop/Notifications";
  const NAME = "org.freedesktop.Notifications";
  bus.export(PATH, {
    methods: {
      Notify: {
        in: "susssasa{sv}i",
        out: "u",
        run: (args) => {
          shown.push(args);
          return [shown.length];
        },
      },
    },
    name: NAME,
    properties: {},
    signals: {},
  });
  await bus.requestName(NAME);
  return {
    click: (id: number) => bus.emit(PATH, NAME, "ActionInvoked", "us", [id, "default"]),
    shown,
  };
}
