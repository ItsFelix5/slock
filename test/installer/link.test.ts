import { afterAll, expect, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { buildBase, linkClient } from "../../packages/installer/src/client";
import { RESOLVE_FROM } from "../../packages/installer/src/paths";
import { unitOf, writePlugin } from "./fixtures";

const BUILD_TIMEOUT = 180_000;

const root = mkdtempSync(join(tmpdir(), "installer-link-"));
afterAll(() => rmSync(root, { force: true, recursive: true }));

test(
  "a plugin cannot ship a second copy of a shared module",
  async () => {
    const inner = Bun.resolveSync("quill/blots/scroll", RESOLVE_FROM);
    const plugin = writePlugin(
      root,
      "doubled",
      { boot: true },
      {
        "client/index.ts": `import Scroll from ${JSON.stringify(inner)};\nexport default () => Scroll;\n`,
      },
    );
    const base = await buildBase(false);

    await expect(linkClient([unitOf(plugin)], base, false)).rejects.toThrow("Bundled twice");
  },
  BUILD_TIMEOUT,
);

test(
  "the entry stylesheets ship as one request",
  async () => {
    const plugin = writePlugin(
      root,
      "plain",
      { boot: true },
      { "client/index.ts": "export default () => {};\n" },
    );
    const base = await buildBase(false);
    const client = await linkClient([unitOf(plugin)], base, false);
    const links = client.html(false).match(/rel="stylesheet"/g) ?? [];

    expect(links).toHaveLength(1);
    const href = client.html(false).match(/href="([^"]+\.css)" rel="stylesheet"/)?.[1] ?? "";
    expect(client.files.get(href)?.contentType).toBe("text/css;charset=utf-8");
    expect([...client.files.keys()].filter((url) => url.endsWith(".css"))).toEqual([href]);
  },
  BUILD_TIMEOUT,
);

test(
  "the editor libraries stay out of the startup scripts",
  async () => {
    const plugin = writePlugin(
      root,
      "quiet",
      { boot: true },
      { "client/index.ts": "export default () => {};\n" },
    );
    const base = await buildBase(false);
    const client = await linkClient([unitOf(plugin)], base, false);

    expect(client.files.has(base.libUrls["libs-editor"])).toBe(true);
    expect(client.html(false)).toContain(base.libUrls.libs);
    expect(client.html(false)).not.toContain(base.libUrls["libs-editor"]);
  },
  BUILD_TIMEOUT,
);
