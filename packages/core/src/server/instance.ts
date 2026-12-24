import { mkdirSync } from "node:fs";
import { join } from "node:path";
import type { Manifest } from "../types";

export type UnitInfo = Manifest & {
  client: boolean;
  server: boolean;
  off: boolean;
  source: string;
};

export type InstanceService = {
  dev: boolean;
  clientDir: string | undefined;
  port: number;
  units: UnitInfo[];
  dataDir(id: string): string;
};

export function createInstance(options: {
  dev: boolean;
  clientDir?: string;
  dataDir: string;
  port: number;
  units: UnitInfo[];
}): InstanceService {
  return {
    port: options.port,
    clientDir: options.clientDir,
    dataDir: (id) => {
      const dir = join(options.dataDir, id);
      mkdirSync(dir, { recursive: true });
      return dir;
    },
    dev: options.dev,
    units: options.units,
  };
}
