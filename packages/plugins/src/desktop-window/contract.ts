// One switch: start at login and stay signed in, so notifications arrive with no window open.
export type DesktopSettings = { background: boolean };

// `build` changes when the app is updated, and tells an older page to reload.
export type DesktopState = DesktopSettings & { build: number };

// The window takes this title for a moment, so the app can find it and bring it forward.
export const RAISE_TITLE = "slock: opening";

export type DesktopWindowService = {
  // Undefined unless this page is served by the app's own server.
  state: () => DesktopState | undefined;
  changed: (next: DesktopState) => void;
};

declare module "@slock/core/types" {
  interface Services {
    "desktop-window": DesktopWindowService;
  }
}
