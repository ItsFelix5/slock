import type { Bus } from "./dbus/bus";

const SERVICE = "org.freedesktop.Notifications";
const PATH = "/org/freedesktop/Notifications";
const REMEMBERED = 50;

export type Notice = { body: string; title: string; url: string };

const escapeMarkup = (text: string) =>
  text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");

export async function createNotifier(bus: Bus, activate: (url: string) => void) {
  const urls = new Map<number, string>();
  await bus.subscribe(SERVICE, "ActionInvoked", ([id]) => {
    const url = urls.get(Number(id));
    urls.delete(Number(id));
    if (url) activate(url);
  });

  return async (notice: Notice) => {
    const hints = [["desktop-entry", { sig: "s", value: "slock" }]];
    const [id] = await bus.call(SERVICE, PATH, SERVICE, "Notify", "susssasa{sv}i", [
      "Slock",
      0,
      "",
      notice.title,
      escapeMarkup(notice.body),
      ["default", "Open"],
      hints,
      -1,
    ]);
    urls.set(Number(id), notice.url);
    const [oldest] = urls.keys();
    if (urls.size > REMEMBERED && oldest !== undefined) urls.delete(oldest);
  };
}
