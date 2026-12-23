import { afterEach, expect, test } from "bun:test";
import { createHost } from "@slock/core";
import { runHttp } from "@slock/core/http";
import { setHost } from "@slock/core/services";
import setup from "../../../../packages/plugins/src/http/server";

const host = createHost();

afterEach(() => host.stop());

async function headersFor(init: ResponseInit, body: BodyInit | null = "x") {
  setHost(host);
  await host.register(
    { id: "http", setup },
    { id: "page", setup: (ctx) => ctx.add("http", () => new Response(body, init)) },
  );
  const url = new URL("http://slock.test/anything");
  const res = await runHttp(host.items("http"), {
    req: new Request(url),
    upgrade: () => false,
    url,
  });
  return res?.headers;
}

test.each([
  ["text/html"],
  ["image/svg+xml"],
  ["text/javascript"],
  ["application/pdf"],
  ["application/xhtml+xml"],
  ["text/plain"],
])("%s keeps the policy", async (type) => {
  const headers = await headersFor({ headers: { "content-type": type } });
  expect(headers?.get("content-security-policy")).toContain("default-src 'none'");
});

test.each([
  ["application/json"],
  ["application/json; charset=utf-8"],
  ["text/css"],
  ["image/png"],
  ["video/mp4"],
  ["font/woff2"],
])("%s skips the policy", async (type) => {
  const headers = await headersFor({ headers: { "content-type": type } });
  expect(headers?.has("content-security-policy")).toBe(false);
  expect(headers?.get("x-content-type-options")).toBe("nosniff");
});

test("a 304 skips the policy", async () => {
  expect((await headersFor({ status: 304 }, null))?.has("content-security-policy")).toBe(false);
});

test("a response with no type keeps the policy", async () => {
  expect((await headersFor({}, null))?.has("content-security-policy")).toBe(true);
});
