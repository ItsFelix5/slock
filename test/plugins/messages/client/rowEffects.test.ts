import { expect, test } from "bun:test";
import { join } from "node:path";

const REPO = join(import.meta.dir, "../../../..");
const RULE = /([^{}]+)\{([^{}]*)/g;
const INNER_ROW = /\.message-row(?![\w-])[^\s>+~]*\s*(,|$)/;
const EFFECT = /(?<![\w-])(background[\w-]*|box-shadow|opacity|filter)\s*:/;

test("row effects go on .message-row-group so they cover the whole message", async () => {
  const offenders: string[] = [];
  for await (const file of new Bun.Glob("packages/*/src/**/*.{css,ts}").scan({ cwd: REPO })) {
    const source = await Bun.file(join(REPO, file)).text();
    for (const [, selector = "", body = ""] of source.matchAll(RULE)) {
      if (INNER_ROW.test(selector.trim()) && EFFECT.test(body))
        offenders.push(`${file}: ${selector.trim()}`);
    }
  }
  expect(offenders).toEqual([]);
});
