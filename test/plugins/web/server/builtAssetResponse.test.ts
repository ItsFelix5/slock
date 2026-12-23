import { describe, expect, test } from "bun:test";
import { brotliDecompressSync } from "node:zlib";
import { encodeBlob } from "../../../../packages/plugins/src/http/server/api/compression";
import { builtAssetResponse } from "../../../../packages/plugins/src/web/server/staticFiles";

const source = "export const value = 1;\n".repeat(200);
const file = { contentType: "text/javascript", contents: new Blob([source]) };

function request(acceptEncoding?: string) {
  return new Headers(acceptEncoding ? { "accept-encoding": acceptEncoding } : {});
}

describe("builtAssetResponse", () => {
  test("serves brotli when accepted and the bytes decode to the source", async () => {
    const res = await builtAssetResponse(file, "/assets/a.js", request("gzip, br"));
    expect(res.headers.get("content-encoding")).toBe("br");
    expect(res.headers.get("vary")).toBe("Accept-Encoding");
    expect(res.headers.get("cache-control")).toBe("public, max-age=31536000, immutable");
    const decoded = brotliDecompressSync(await res.bytes()).toString();
    expect(decoded).toBe(source);
  });

  test("falls back to gzip and then to the raw blob", async () => {
    const gz = await builtAssetResponse(file, "/assets/a.js", request("gzip"));
    expect(gz.headers.get("content-encoding")).toBe("gzip");
    expect(Bun.gunzipSync(await gz.bytes())).toEqual(new TextEncoder().encode(source));
    const raw = await builtAssetResponse(file, "/assets/a.js", request());
    expect(raw.headers.get("content-encoding")).toBeNull();
    expect(await raw.text()).toBe(source);
  });

  test("never compresses binary content", async () => {
    const png = { contentType: "image/png", contents: new Blob([new Uint8Array(4096)]) };
    const res = await builtAssetResponse(png, "/assets/a.png", request("br"));
    expect(res.headers.get("content-encoding")).toBeNull();
  });
});

describe("encodeBlob", () => {
  test("compresses a blob once per encoding", async () => {
    const first = await encodeBlob(file.contents, "br");
    const second = await encodeBlob(file.contents, "br");
    expect(second?.bytes).toBe(first?.bytes);
  });

  test("leaves small blobs alone", async () => {
    expect(await encodeBlob(new Blob(["tiny"]), "br")).toBeUndefined();
  });
});
