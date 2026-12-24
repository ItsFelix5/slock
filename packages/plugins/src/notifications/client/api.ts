import type { Component } from "solid-js";
import type { createDesktopNotificationsStore } from "./store";

declare module "@slock/core/types" {
  interface Points {
    "notifications.section": Component;
  }
  interface Services {
    notifications: ReturnType<typeof createDesktopNotificationsStore>;
  }
}
