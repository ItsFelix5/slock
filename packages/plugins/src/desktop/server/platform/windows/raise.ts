import { RAISE_TITLE } from "../../../protocol/wire";
import { openWin32, wide } from "./ffi";

const SW_RESTORE = 9;

// Every Chromium window has this class. The page has titled itself so it can be told apart.
export function raiseWindow(title = RAISE_TITLE): boolean {
  const { ptr, user32 } = openWin32();
  const className = wide("Chrome_WidgetWin_1");
  const text = Buffer.alloc(512);
  let window = user32.FindWindowExW(null, null, ptr(className), null);
  while (window) {
    const length = user32.GetWindowTextW(window, ptr(text), 255);
    if (text.toString("utf16le", 0, length * 2).includes(title)) {
      if (user32.IsIconic(window)) user32.ShowWindow(window, SW_RESTORE);
      return user32.SetForegroundWindow(window) !== 0;
    }
    window = user32.FindWindowExW(null, window, ptr(className), null);
  }
  return false;
}
