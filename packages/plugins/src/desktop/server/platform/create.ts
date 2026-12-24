import { linuxPlatform } from "./linux";
import { macPlatform } from "./macos";
import type { Platform, PlatformOptions } from "./platform";
import { windowsPlatform } from "./windows";

// process.platform is written out each time, which lets a compiled build drop the other systems.
export function createPlatform(options: PlatformOptions): Platform {
  if (process.platform === "win32") return windowsPlatform(options);
  if (process.platform === "darwin") return macPlatform(options);
  return linuxPlatform(options);
}
