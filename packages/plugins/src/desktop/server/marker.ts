import { existsSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";

// An empty file in the runtime folder while a window is open. It outlives the app, so the next
// start knows to wait for that window to reconnect instead of opening a second one.
export function windowMarker(runtimeDir: string | undefined, port: number) {
  const path = runtimeDir ? join(runtimeDir, `slock-window-${port}`) : undefined;
  return {
    exists: () => !!path && existsSync(path),
    set(open: boolean) {
      if (!path) return;
      try {
        if (open) writeFileSync(path, "");
        else rmSync(path, { force: true });
      } catch (error) {
        console.error("could not record the open window", error);
      }
    },
  };
}
