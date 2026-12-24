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

const ask = { open: true, url: "slack://open" };

test("hands the request to the running app under its own name", async () => {
  const app = running({ app: "slock", window: true });
  expect(await handOff(fetch, app.port, ask)).toEqual({ window: true });
  expect(app.seen).toEqual([
    { body: ask, host: `slock.localhost:${app.port}`, path: "/api/desktop/open" },
  ]);
  await app.stop();
  expect(await handOff(fetch, app.port, ask)).toBeUndefined();
});

test("does not mistake another server for the app", async () => {
  const other = running({ ok: true });
  expect(await handOff(fetch, other.port, ask)).toBeUndefined();
  await other.stop();
});
