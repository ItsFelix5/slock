import { expect, test } from "bun:test";
import { handOff } from "../../../../packages/plugins/src/desktop/server/handoff";

// Stands in for the running app, on a real port because the Host header is the point.
function running(reply: unknown) {
  const seen: { body: unknown; host: string | null; path: string }[] = [];
  const server = Bun.serve({
    async fetch(req) {
      seen.push({
        body: await req.json(),
        host: req.headers.get("host"),
        path: new URL(req.url).pathname,
      });
      return Response.json(reply);
    },
    hostname: "127.0.0.1",
    port: 0,
  });
  return { port: server.port ?? 0, seen, stop: () => server.stop(true) };
}

const ask = { build: 7, open: true, url: "slack://open" };

test("hands the request to the running app under its own name", async () => {
  const app = running({ app: "slock", window: true });
  expect(await handOff(fetch, app.port, ask)).toEqual({ kind: "running", window: true });
  expect(app.seen).toEqual([
    { body: ask, host: `slock.localhost:${app.port}`, path: "/api/desktop/open" },
  ]);
  await app.stop();
  expect(await handOff(fetch, app.port, ask)).toBeUndefined();
});

test("hears that a different build is making way", async () => {
  const app = running({ app: "slock", replaced: true });
  expect(await handOff(fetch, app.port, ask)).toEqual({ kind: "replaced" });
  await app.stop();
});

test("does not mistake another server for the app, and says the port is taken", async () => {
  const other = running({ ok: true });
  expect(await handOff(fetch, other.port, ask)).toEqual({ kind: "taken" });
  await other.stop();
});
