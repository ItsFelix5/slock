import { createHost } from "../host/host";
import { setHost } from "../services";
import type { PluginDef } from "../types";
import { type HttpContext, runHttp, UPGRADED, type WsData } from "./http";
import { createInstance, type UnitInfo } from "./instance";

type ServerOptions = {
  plugins: PluginDef[];
  units: UnitInfo[];
  dataDir: string;
  clientDir?: string;
  dev?: boolean;
};

const DEFAULT_PORT = 5175;

export async function startServer(options: ServerOptions): Promise<void> {
  const port = Number(Bun.env.SLOCK_PORT) || DEFAULT_PORT;
  const host = createHost();
  setHost(host);
  const instance = createInstance({ ...options, dev: options.dev === true, port });
  await host.register({ id: "instance", setup: (ctx) => ctx.provide("instance", instance) });
  await host.register(...options.plugins);
  for (const { id, status } of host.list()) {
    if (status.state === "failed" || status.state === "blocked")
      console.error(`plugin ${id} ${status.state}: ${status.error}`);
  }

  const listeners = host.items("server.listener");
  const hostnames = listeners.flatMap((listener) => listener.hostnames ?? []);
  const serve = (hostname: string) =>
    Bun.serve<WsData>({
      async fetch(req, server) {
        const c: HttpContext = {
          req,
          upgrade: (data) => server.upgrade(req, { data }),
          url: new URL(req.url),
        };
        const res = await runHttp(host.items("http"), c);
        return res === UPGRADED ? undefined : res;
      },
      hostname,
      port,
      websocket: {
        close(ws) {
          for (const handlers of host.items("ws")) handlers.close?.(ws);
        },
        message(ws, message) {
          for (const handlers of host.items("ws")) handlers.message?.(ws, message);
        },
        open(ws) {
          for (const handlers of host.items("ws")) handlers.open?.(ws);
        },
      },
    });

  const [first = "0.0.0.0", ...others] = hostnames;
  serve(first);
  for (const hostname of others) {
    try {
      serve(hostname);
    } catch (error) {
      // A machine without IPv6 has nobody to take ::1 either. A port already in use is fatal.
      if (!isMissingAddress(error)) throw error;
    }
  }
  for (const listener of listeners) listener.started?.(port);

  console.log(`(${instance.dev ? "dev" : "production"}): http://localhost:${port}`);
}

const NO_SUCH_ADDRESS = new Set<unknown>(["EADDRNOTAVAIL", "EAFNOSUPPORT"]);

const isMissingAddress = (error: unknown) =>
  error instanceof Error && "code" in error && NO_SUCH_ADDRESS.has(error.code);
