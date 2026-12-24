import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { sessionAddress } from "../../../../packages/plugins/src/desktop/server/platform/linux/dbus/bus";
import {
  decode,
  encode,
} from "../../../../packages/plugins/src/desktop/server/platform/linux/dbus/marshal";
import { createNotifier } from "../../../../packages/plugins/src/desktop/server/platform/linux/notify";
import { createTray } from "../../../../packages/plugins/src/desktop/server/platform/linux/tray/sni";
import { fakeNotificationServer, fakeTrayHost, hasDbus, startPrivateBus } from "./privateBus";

test("nested values survive encoding", () => {
  const sig = "sa{sv}(ia{sv}av)bxd";
  const variant = { sig: "s", value: "é" };
  const values = [
    "hi",
    [["k", variant]],
    [1, [["label", variant]], [{ sig: "i", value: -2 }]],
    true,
    -5,
    1.5,
  ];
  expect(decode(sig, Uint8Array.from(encode(sig, values)))).toEqual(values);
});

test("finds the session bus socket", () => {
  expect(sessionAddress("unix:path=/run/a%20b,guid=1", 7)).toBe("/run/a b");
  expect(sessionAddress("tcp:host=x;unix:abstract=/tmp/z", 7)).toBe("\0/tmp/z");
  expect(sessionAddress(undefined, 7)).toBe("/run/user/7/bus");
});

describe.skipIf(!hasDbus)("on a real bus", () => {
  let daemon: Awaited<ReturnType<typeof startPrivateBus>>;
  beforeAll(async () => {
    daemon = await startPrivateBus();
  });
  afterAll(() => daemon.stop());

  const item = "org.kde.StatusNotifierItem";

  test("registers the tray icon, also with a host that starts later, and runs its menu", async () => {
    const clicked: string[] = [];
    const app = await daemon.connect();
    const tray = await createTray(app, {
      open: () => clicked.push("open"),
      quit: () => clicked.push("quit"),
    });
    expect(tray.shown()).toBe(false);

    const panel = await daemon.connect();
    const host = await fakeTrayHost(panel);
    while (!tray.shown()) await Bun.sleep(10);
    const [name = ""] = host.items;
    expect(name).toStartWith(item);

    await panel.call(name, "/StatusNotifierItem", item, "Activate", "ii", [0, 0]);
    const menu = "com.canonical.dbusmenu";
    const [, layout] = await panel.call(name, "/MenuBar", menu, "GetLayout", "iias", [0, -1, []]);
    expect(JSON.stringify(layout)).toContain("Quit");
    await panel.call(name, "/MenuBar", menu, "Event", "isvu", [2, "clicked", variant(), 0]);
    expect(clicked).toEqual(["open", "quit"]);

    const [properties] = await panel.call(
      name,
      "/StatusNotifierItem",
      "org.freedesktop.DBus.Properties",
      "GetAll",
      "s",
      [item],
    );
    expect(JSON.stringify(properties)).toContain("IconPixmap");
  });

  test("shows a notification and reports a click on it, but not on another program's", async () => {
    const server = await fakeNotificationServer(await daemon.connect());
    const opened: unknown[] = [];
    const notify = await createNotifier(await daemon.connect(), (url) => opened.push(url));
    const url = "slack://channel?id=C1&message=1.000001";
    await notify({ body: "a <b> & c", title: "Ann", url });
    expect(server.shown[0]?.[3]).toBe("Ann");
    expect(server.shown[0]?.[4]).toBe("a &lt;b&gt; &amp; c");

    server.click(99);
    server.click(1);
    while (!opened.length) await Bun.sleep(10);
    expect(opened).toEqual([url]);
  });

  test("only one instance can own the app's name", async () => {
    const first = await daemon.connect();
    const second = await daemon.connect();
    expect(await first.requestName("app.slock.Test")).toBe(true);
    expect(await second.requestName("app.slock.Test")).toBe(false);
  });
});

function variant() {
  return { sig: "i", value: 0 };
}
