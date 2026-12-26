import type { Pointer } from "bun:ffi";
import type { Env } from "@slock/core";
import { iconPng } from "../icon";
import { openWin32, type Win32, wide } from "./ffi";
import { CALLBACK_MESSAGE, iconData, NIM } from "./notifyData";

// How often waiting window messages are handled, so how late a click can be.
const PUMP_MS = 100;
const WM_LBUTTONUP = 0x202;
const WM_RBUTTONUP = 0x205;
const BALLOON_CLICKED = 0x405;
// TPM_RETURNCMD | TPM_RIGHTBUTTON
const MENU_FLAGS = 0x102;
const OPEN = 1;
const QUIT = 2;
const STOCK_APPLICATION_ICON = 32512;

export type TrayEvents = { open: () => void; quit: () => void; noticeClicked: () => void };

type Clock = Pick<Env, "clearInterval" | "setInterval" | "setTimeout">;

function createMenu({ ptr, user32 }: Win32) {
  const menu = user32.CreatePopupMenu();
  for (const [id, label] of [
    [OPEN, "Open"],
    [QUIT, "Quit"],
  ] as const)
    user32.AppendMenuW(menu, 0, id, ptr(wide(label)));
  return menu;
}

// A tray icon needs a window to report to. It is never shown, and its messages are polled
// because waiting for them would stop the server.
export function createTray(png: Uint8Array | undefined, clock: Clock, events: TrayEvents) {
  const win32 = openWin32();
  const { JSCallback, ptr, shell32, user32 } = win32;
  const load = (image: Uint8Array) =>
    user32.CreateIconFromResourceEx(ptr(image), image.length, 1, 0x30000, 16, 16, 0);
  const hicon = (png && load(png)) || user32.LoadIconW(null, STOCK_APPLICATION_ICON);
  const missed = load(iconPng(32, true));
  let marked = false;
  const restarted = user32.RegisterWindowMessageW(ptr(wide("TaskbarCreated")));
  const menu = createMenu(win32);
  const data = iconData("slock");
  let added = false;
  const add = () => {
    added = shell32.Shell_NotifyIconW(NIM.add, ptr(data)) !== 0;
  };
  // Outside the window procedure, so nothing long runs inside a native call.
  const later = (run: () => void) => clock.setTimeout(run, 0);

  function showMenu(window: Pointer) {
    const point = Buffer.alloc(8);
    user32.GetCursorPos(ptr(point));
    // Without this the menu stays open after clicking elsewhere.
    user32.SetForegroundWindow(window);
    const chosen = user32.TrackPopupMenu(
      menu,
      MENU_FLAGS,
      point.readInt32LE(0),
      point.readInt32LE(4),
      0,
      window,
      null,
    );
    user32.PostMessageW(window, 0, 0, 0);
    if (chosen === OPEN) later(events.open);
    if (chosen === QUIT) later(events.quit);
  }

  const procedure = new JSCallback(
    (window: Pointer, message: number, wparam: bigint, lparam: bigint) => {
      if (message === CALLBACK_MESSAGE) {
        const event = Number(lparam) & 0xffff;
        if (event === WM_LBUTTONUP) later(events.open);
        if (event === BALLOON_CLICKED) later(events.noticeClicked);
        if (event === WM_RBUTTONUP) showMenu(window);
        return 0;
      }
      if (message === restarted) add();
      return user32.DefWindowProcW(window, message, wparam, lparam);
    },
    { args: ["ptr", "u32", "u64", "i64"], returns: "i64" },
  );

  // WNDCLASSEXW: its size, the window procedure and the class name are all that matter.
  const name = wide("slock-tray");
  const type = Buffer.alloc(80);
  type.writeUInt32LE(80, 0);
  type.writeBigUInt64LE(BigInt(Number(procedure.ptr)), 8);
  type.writeBigUInt64LE(BigInt(ptr(name)), 64);
  user32.RegisterClassExW(ptr(type));
  const window = user32.CreateWindowExW(
    0,
    ptr(name),
    ptr(name),
    0,
    0,
    0,
    0,
    0,
    null,
    null,
    null,
    null,
  );
  if (!window) throw new Error("could not create the tray window");
  data.writeBigUInt64LE(BigInt(window), 8);
  data.writeBigUInt64LE(BigInt(hicon ?? 0), 32);
  add();

  const message = Buffer.alloc(48);
  const pump = clock.setInterval(() => {
    while (user32.PeekMessageW(ptr(message), null, 0, 0, 1)) {
      user32.TranslateMessage(ptr(message));
      user32.DispatchMessageW(ptr(message));
    }
  }, PUMP_MS);

  return {
    shown: () => added,
    notify(balloon: Buffer): boolean {
      return shell32.Shell_NotifyIconW(NIM.modify, ptr(balloon)) !== 0;
    },
    unread(on: boolean) {
      if (on === marked) return;
      marked = on;
      data.writeBigUInt64LE(BigInt((on ? missed : hicon) ?? 0), 32);
      if (added) shell32.Shell_NotifyIconW(NIM.modify, ptr(data));
    },
    remove() {
      clock.clearInterval(pump);
      if (added) shell32.Shell_NotifyIconW(NIM.delete, ptr(data));
      added = false;
    },
    window,
  };
}
