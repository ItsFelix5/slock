// The native libraries are loaded with require inside functions, so builds for other systems drop
// this code and keep the compiler's trimming.
const bun = (): typeof import("bun:ffi") => require("bun:ffi");

export const wide = (text: string) => Buffer.from(`${text}\0`, "utf16le");

export function openWin32() {
  const { dlopen, JSCallback, ptr } = bun();
  const user32 = dlopen("user32.dll", {
    AppendMenuW: { args: ["ptr", "u32", "u64", "ptr"], returns: "i32" },
    CreateIconFromResourceEx: {
      args: ["ptr", "u32", "i32", "u32", "i32", "i32", "u32"],
      returns: "ptr",
    },
    CreatePopupMenu: { args: [], returns: "ptr" },
    CreateWindowExW: {
      args: ["u32", "ptr", "ptr", "u32", "i32", "i32", "i32", "i32", "ptr", "ptr", "ptr", "ptr"],
      returns: "ptr",
    },
    DefWindowProcW: { args: ["ptr", "u32", "u64", "i64"], returns: "i64" },
    DispatchMessageW: { args: ["ptr"], returns: "i64" },
    FindWindowExW: { args: ["ptr", "ptr", "ptr", "ptr"], returns: "ptr" },
    GetCursorPos: { args: ["ptr"], returns: "i32" },
    GetWindowTextW: { args: ["ptr", "ptr", "i32"], returns: "i32" },
    IsIconic: { args: ["ptr"], returns: "i32" },
    LoadIconW: { args: ["ptr", "u64"], returns: "ptr" },
    PeekMessageW: { args: ["ptr", "ptr", "u32", "u32", "u32"], returns: "i32" },
    PostMessageW: { args: ["ptr", "u32", "u64", "i64"], returns: "i32" },
    RegisterClassExW: { args: ["ptr"], returns: "u16" },
    RegisterWindowMessageW: { args: ["ptr"], returns: "u32" },
    SetForegroundWindow: { args: ["ptr"], returns: "i32" },
    ShowWindow: { args: ["ptr", "i32"], returns: "i32" },
    TrackPopupMenu: { args: ["ptr", "u32", "i32", "i32", "i32", "ptr", "ptr"], returns: "i32" },
    TranslateMessage: { args: ["ptr"], returns: "i32" },
  }).symbols;
  const shell32 = dlopen("shell32.dll", {
    Shell_NotifyIconW: { args: ["u32", "ptr"], returns: "i32" },
  }).symbols;
  return { JSCallback, ptr, shell32, user32 };
}

export type Win32 = ReturnType<typeof openWin32>;
