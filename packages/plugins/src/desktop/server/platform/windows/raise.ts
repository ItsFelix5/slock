import { RAISE_TITLE } from "@slock/plugins/desktop-window/contract";
import { openWin32, wide } from "./ffi";

const SW_RESTORE = 9;
const WM_CLOSE = 0x10;

// Every Chromium window has this class. The page has titled itself so it can be told apart.
function findWindow(title: string) {
  const win32 = openWin32();
  const { ptr, user32 } = win32;
  const className = wide("Chrome_WidgetWin_1");
  const text = Buffer.alloc(512);
  let window = user32.FindWindowExW(null, null, ptr(className), null);
  while (window) {
    const length = user32.GetWindowTextW(window, ptr(text), 255);
    if (text.toString("utf16le", 0, length * 2).includes(title)) return { user32, window };
    window = user32.FindWindowExW(null, window, ptr(className), null);
  }
  return null;
}

export function raiseWindow(title = RAISE_TITLE): boolean {
  const found = findWindow(title);
  if (!found) return false;
  const { user32, window } = found;
  if (user32.IsIconic(window)) user32.ShowWindow(window, SW_RESTORE);
  return user32.SetForegroundWindow(window) !== 0;
}

export function closeWindow(title = RAISE_TITLE): boolean {
  const found = findWindow(title);
  return !!found && found.user32.PostMessageW(found.window, WM_CLOSE, 0, 0) !== 0;
}
