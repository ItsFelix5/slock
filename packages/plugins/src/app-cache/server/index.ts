import { readdir } from "node:fs/promises";
import type { Setup } from "@slock/core";
import { appCacheWorker } from "../protocol/worker";

const NOT_PRECACHED = /\.(map|br|gz)$/;

export async function workerScript(clientDir: string): Promise<string> {
  const names = await readdir(`${clientDir}/assets`);
  const assets = names
    .filter((name) => !NOT_PRECACHED.test(name))
    .sort()
    .map((name) => `/assets/${name}`);
  const build = { assets, id: Bun.hash(assets.join("\n")).toString(36) };
  return `(${appCacheWorker})(self, ${JSON.stringify(build)});\n`;
}

const setup: Setup = async (ctx) => {
  const { clientDir, dev } = ctx.get("instance");
  // The dev server rebuilds in memory, where a cached page would only get in the way.
  const script = clientDir && !dev ? await workerScript(clientDir) : undefined;
  ctx.add("http", (c, next) => {
    if (c.url.pathname !== "/sw.js") return next();
    if (!script) return new Response(null, { status: 404 });
    return new Response(script, {
      headers: { "cache-control": "no-cache", "content-type": "text/javascript" },
    });
  });
};

export default setup;
