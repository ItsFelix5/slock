import type { Env } from "@slock/core";
import type { Shell, ShellActions } from "../platform";
import { balloonData } from "./notifyData";
import { createTray } from "./tray";

export async function connectWindows(
  { activate, quit }: ShellActions,
  icon: string | undefined,
  clock: Pick<Env, "clearInterval" | "setInterval" | "setTimeout">,
): Promise<Shell> {
  // A balloon click says nothing about which balloon, so it goes to the latest one.
  let latest: string | undefined;
  const png = icon ? await Bun.file(icon).bytes() : undefined;
  const tray = createTray(png, clock, {
    noticeClicked: () => activate(latest),
    open: () => activate(),
    quit,
  });
  if (!tray.shown()) console.error("the tray icon could not be added");
  process.on("exit", tray.remove);
  return {
    close: tray.remove,
    notify: ({ body, title, url }) => {
      latest = url;
      return tray.notify(balloonData(tray.window, title, body))
        ? Promise.resolve()
        : Promise.reject(new Error("Shell_NotifyIconW refused the notification"));
    },
    trayShown: tray.shown,
    unread: tray.unread,
  };
}
