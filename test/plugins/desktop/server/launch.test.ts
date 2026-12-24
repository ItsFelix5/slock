import { expect, test } from "bun:test";
import {
  desktopEntry,
  entryPaths,
  selfCommand,
} from "../../../../packages/plugins/src/desktop/server/entries";
import { createGuard } from "../../../../packages/plugins/src/desktop/server/guard";
import { parseOptions } from "../../../../packages/plugins/src/desktop/server/options";
import { createOpener } from "../../../../packages/plugins/src/desktop/server/window";

test("stays out of the way unless started as the app", () => {
  expect(parseOptions([], {})).toBeUndefined();
  expect(parseOptions(["--port", "1"], {})).toBeUndefined();
  expect(parseOptions(["--app"], {})).toEqual({
    action: "run",
    background: false,
    browser: undefined,
  });
  expect(parseOptions(["--background"], { SLOCK_BROWSER: "brave" })).toMatchObject({
    background: true,
    browser: "brave",
  });
  expect(parseOptions(["--install"], {})?.action).toBe("install");
});

function open(found: string[], chosen?: string) {
  const ran: string[][] = [];
  createOpener({
    chosen,
    launch: (command) => ran.push(command),
    which: (name) => (found.includes(name) ? `/bin/${name}` : null),
  })("http://x");
  return ran;
}

test("opens an app window, or a tab without a Chromium browser", () => {
  expect(open(["chromium", "xdg-open"])).toEqual([
    ["/bin/chromium", "--app=http://x", "--no-first-run"],
  ]);
  expect(open(["chromium", "helium"], "helium")[0]?.[0]).toBe("/bin/helium");
  expect(open(["xdg-open"])).toEqual([["/bin/xdg-open", "http://x"]]);
  expect(open([])).toEqual([]);
});

test("writes entries that survive awkward paths", () => {
  expect(desktopEntry(['/a b/$x"%', "--app"], undefined)).toContain(
    'Exec="/a b/\\$x\\"%%" "--app"\n',
  );
  expect(selfCommand("/usr/bin/bun", "/srv/server.js")).toEqual(["/usr/bin/bun", "/srv/server.js"]);
  expect(selfCommand("/opt/slock", "/$bunfs/root/slock")).toEqual(["/opt/slock"]);
  expect(entryPaths({ HOME: "/h" }).autostart).toBe("/h/.config/autostart/slock.desktop");
  expect(entryPaths({ HOME: "/h", XDG_DATA_HOME: "/d" }).launcher).toBe(
    "/d/applications/slock.desktop",
  );
});

async function ask(headers: Record<string, string>, method = "GET", path = "/") {
  let signedOut = false;
  const guard = createGuard(
    () => 5175,
    () => {
      signedOut = true;
      return Promise.resolve();
    },
  );
  const url = new URL(`http://slock.localhost:5175${path}`);
  const res = await guard(
    { req: new Request(url, { headers, method }), upgrade: () => false, url },
    async () => new Response("served"),
  );
  return { location: res?.headers.get("location"), signedOut, status: res?.status };
}

const home = "slock.localhost:5175";

test("serves only its own name and origin", async () => {
  expect((await ask({ host: home })).status).toBe(200);
  expect((await ask({ host: home, origin: `http://${home}` })).status).toBe(200);
  expect((await ask({ host: home, origin: "http://evil.localhost" })).status).toBe(403);
  expect((await ask({ host: "evil.example:5175" })).status).toBe(403);
  expect(await ask({ host: "localhost:5175" }, "GET", "/a?b=1")).toMatchObject({
    location: `http://${home}/a?b=1`,
    status: 307,
  });
});

test("notices a sign-out", async () => {
  expect((await ask({ host: home }, "DELETE", "/api/session/a1")).signedOut).toBe(true);
  expect((await ask({ host: home }, "DELETE", "/api/drafts/a1")).signedOut).toBe(false);
});
