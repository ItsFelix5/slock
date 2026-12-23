import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { createHost } from "@slock/core";
import { setHost } from "@slock/core/services";
import { historyRoutes } from "../../../../packages/plugins/src/canvas/server/history";
import { createCanvasWire } from "../../../../packages/plugins/src/canvas/server/wire";
import { routes } from "../../../../packages/plugins/src/slack/server/api/router";
import { createFakeEnv } from "../../../support/core";

const creds = { domain: "a.slack.com", route: "T1", slackSession: "s", token: "t" };

let env: ReturnType<typeof createFakeEnv>;
let host: ReturnType<typeof createHost>;

beforeEach(async () => {
  env = createFakeEnv();
  host = createHost({ env });
  setHost(host);
  await host.register({
    id: "slack",
    setup: (ctx) => ctx.provide("slack.inFlight", { pending: new Map() }),
  });
});

afterEach(async () => {
  await host.stop();
});

function request(path: string, init?: { body?: object; method?: string }) {
  const url = new URL(`http://slock.test/api/${path}`);
  const handle = routes(historyRoutes(createCanvasWire(env)));
  return handle(
    {
      creds,
      req: new Request(url, {
        body: init?.body ? JSON.stringify(init.body) : undefined,
        method: init?.method ?? "GET",
      }),
      upgrade: () => false,
      url,
    },
    () => Promise.resolve(new Response(null, { status: 404 })),
  );
}

function fileInfo(access: string, extra: object = {}) {
  env.fetch.respond(/files\.info/, () =>
    Response.json({ file: { access, quip_thread_id: "TH1", ...extra }, ok: true }),
  );
}

function paramsOf(method: string) {
  const call = env.fetch.calls.find((entry) => entry.url.includes(method));
  return new URLSearchParams(String(call?.init?.body));
}

describe("versions list", () => {
  test("maps versions and drops ones without an id or sequence", async () => {
    env.fetch.respond(/quip\.history\.getVersions/, () =>
      Response.json({
        ok: true,
        versions: [
          { author: "U1", created_ms: 5, is_comment_only: true, sequence: 7, version_id: "v7" },
          { author: "U2", sequence: 0, version_id: "v0" },
          { author: "U3", created_ms: 9, sequence: 3 },
          { author: "U4", created_ms: 9, version_id: "v9" },
        ],
      }),
    );
    const res = await request("canvases/F1/versions");
    expect(await res?.json()).toEqual({
      versions: [
        { authorId: "U1", commentOnly: true, createdMs: 5, sequence: 7, versionId: "v7" },
        { authorId: "U2", commentOnly: false, createdMs: 0, sequence: 0, versionId: "v0" },
      ],
    });
  });

  test("asks Slack for 300 versions of the file", async () => {
    env.fetch.respond(/quip\.history\.getVersions/, () => Response.json({ ok: true }));
    await request("canvases/F1/versions");
    const params = paramsOf("quip.history.getVersions");
    expect(params.get("file_id")).toBe("F1");
    expect(params.get("limit")).toBe("300");
    expect(params.get("reason")).toBe("quip-history");
  });

  test("an empty history is an empty list", async () => {
    env.fetch.respond(/quip\.history\.getVersions/, () => Response.json({ ok: true }));
    expect(await (await request("canvases/F1/versions"))?.json()).toEqual({
      versions: [],
    });
  });

  test("a Slack refusal is passed on", async () => {
    env.fetch.respond(/quip\.history\.getVersions/, () =>
      Response.json({ error: "not_allowed_token_type", ok: false }),
    );
    expect((await request("canvases/F1/versions"))?.status).not.toBe(200);
  });
});

describe("one version", () => {
  test("needs the document and an integer sequence", async () => {
    expect((await request("canvases/F1/versions/v1"))?.status).toBe(400);
    expect((await request("canvases/F1/versions/v1?document=D1"))?.status).toBe(400);
    expect((await request("canvases/F1/versions/v1?document=D1&sequence=1.5"))?.status).toBe(400);
  });

  test("a canvas without a thread is a 502", async () => {
    env.fetch.respond(/files\.info/, () => Response.json({ file: {}, ok: true }));
    expect((await request("canvases/F1/versions/v1?document=D1&sequence=2"))?.status).toBe(502);
  });

  test("returns the version bytes as base64", async () => {
    fileInfo("write");
    env.fetch.respond(/load-document-version/, () => new Response(new Uint8Array([1, 2, 3])));
    const res = await request("canvases/F1/versions/v1?document=D1&sequence=2");
    expect(await res?.json()).toEqual({ raw: "AQID" });
    const call = env.fetch.calls.find((entry) => entry.url.includes("load-document-version"));
    expect(new URLSearchParams(String(call?.init?.body)).get("handler")).toBe("114");
  });

  test("a failed load is a 502 with the reason", async () => {
    fileInfo("write");
    env.fetch.respond(/load-document-version/, () =>
      Response.json({ error_description: "gone" }, { status: 404 }),
    );
    const res = await request("canvases/F1/versions/v1?document=D1&sequence=2");
    expect(res?.status).toBe(502);
    expect(await res?.json()).toEqual({ error: "gone" });
  });
});

describe("restore", () => {
  const restore = (body: object) =>
    request("canvases/F1/versions/v1/restore", { body, method: "POST" });

  test("needs an integer sequence", async () => {
    expect((await restore({}))?.status).toBe(400);
    expect((await restore({ sequence: 1.5 }))?.status).toBe(400);
  });

  test("a viewer cannot restore", async () => {
    fileInfo("read");
    expect((await restore({ sequence: 2 }))?.status).toBe(403);
    expect(env.fetch.calls.some((call) => call.url.includes("restoreVersion"))).toBe(false);
  });

  test("a locked canvas cannot be restored by its writer", async () => {
    fileInfo("write", { is_locked: true });
    expect((await restore({ sequence: 2 }))?.status).toBe(403);
  });

  test("an editor restores the chosen sequence", async () => {
    fileInfo("write");
    env.fetch.respond(/quip\.history\.restoreVersion/, () =>
      Response.json({ created_version_id: "v9", ok: true }),
    );
    const res = await restore({ sequence: 2 });
    expect(await res?.json()).toEqual({});
    const params = paramsOf("quip.history.restoreVersion");
    expect(params.get("file_id")).toBe("F1");
    expect(params.get("sequence")).toBe("2");
    expect(params.get("version_id")).toBe("v1");
    expect(params.get("reason")).toBe("quip-history-restore");
  });

  test("a Slack refusal is passed on", async () => {
    fileInfo("owner");
    env.fetch.respond(/quip\.history\.restoreVersion/, () =>
      Response.json({ error: "restricted_action", ok: false }),
    );
    expect((await restore({ sequence: 0 }))?.status).not.toBe(200);
  });
});
