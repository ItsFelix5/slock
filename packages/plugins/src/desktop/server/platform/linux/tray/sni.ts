import { iconArgb } from "../../icon";
import type { Bus } from "../dbus/bus";
import type { Interface } from "../dbus/interface";
import { menuInterface } from "./menu";

const ITEM_PATH = "/StatusNotifierItem";
const MENU_PATH = "/MenuBar";
const WATCHER = "org.kde.StatusNotifierWatcher";
const ICON_SIZE = 48;
const TITLE = "Slock";

function itemInterface(open: () => void, unread: () => boolean): Interface {
  const text = (value: string) => ({ get: () => value, sig: "s" });
  const activate = () => {
    open();
    return [];
  };
  const noPixmap = { get: () => [], sig: "a(iiay)" };
  return {
    methods: {
      Activate: { in: "ii", out: "", run: activate },
      ContextMenu: { in: "ii", out: "", run: () => [] },
      Scroll: { in: "is", out: "", run: () => [] },
      SecondaryActivate: { in: "ii", out: "", run: activate },
    },
    name: "org.kde.StatusNotifierItem",
    properties: {
      AttentionIconName: text(""),
      AttentionIconPixmap: noPixmap,
      AttentionMovieName: text(""),
      Category: text("ApplicationStatus"),
      IconName: text(""),
      IconPixmap: {
        get: () => [[ICON_SIZE, ICON_SIZE, iconArgb(ICON_SIZE, unread())]],
        sig: "a(iiay)",
      },
      IconThemePath: text(""),
      Id: text("slock"),
      ItemIsMenu: { get: () => false, sig: "b" },
      Menu: { get: () => MENU_PATH, sig: "o" },
      OverlayIconName: text(""),
      OverlayIconPixmap: noPixmap,
      Status: text("Active"),
      Title: text(TITLE),
      ToolTip: { get: () => ["", [], TITLE, ""], sig: "(sa(iiay)ss)" },
      WindowId: { get: () => 0, sig: "u" },
    },
    signals: { NewIcon: "", NewStatus: "s", NewTitle: "", NewToolTip: "" },
  };
}

export async function createTray(bus: Bus, actions: { open(): void; quit(): void }) {
  const name = `org.kde.StatusNotifierItem-${process.pid}-1`;
  let shown = false;
  let marked = false;
  bus.export(
    ITEM_PATH,
    itemInterface(actions.open, () => marked),
  );
  bus.export(
    MENU_PATH,
    menuInterface([
      { label: "Open", run: actions.open },
      { label: "Quit", run: actions.quit },
    ]),
  );
  await bus.requestName(name);

  async function register() {
    const path = "/StatusNotifierWatcher";
    shown = await bus.call(WATCHER, path, WATCHER, "RegisterStatusNotifierItem", "s", [name]).then(
      () => true,
      () => false,
    );
  }

  // At login the panel that hosts the tray often starts after us, and it can restart.
  const follow = ([changed, , owner]: unknown[]) => {
    if (changed !== WATCHER) return;
    if (owner) void register();
    else shown = false;
  };
  await bus.subscribe("org.freedesktop.DBus", "NameOwnerChanged", follow, WATCHER);
  await register();

  return {
    shown: () => shown,
    unread(on: boolean) {
      if (on === marked) return;
      marked = on;
      bus.emit(ITEM_PATH, "org.kde.StatusNotifierItem", "NewIcon");
    },
  };
}
