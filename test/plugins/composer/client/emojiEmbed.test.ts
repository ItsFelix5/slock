import { afterEach, beforeEach, expect, test } from "bun:test";
import { createEmojiSource, type EmojiList } from "@slock/blockkit";
import { createHost } from "@slock/core";
import { setHost, solidReactive } from "@slock/core/solid";
import type { Services } from "@slock/core/types";
import Quill from "@slock/ui/editor/quill";
import { createFakeEnv, partialService } from "../../../support/core";
import "../../../../packages/plugins/src/composer/client/lib/emojiEmbed";

let host: ReturnType<typeof createHost>;
let deliver: (list: EmojiList) => void;

beforeEach(async () => {
  const source = createEmojiSource(
    () =>
      new Promise<EmojiList>((resolve) => {
        deliver = resolve;
      }),
  );
  host = createHost({ env: createFakeEnv(), reactive: solidReactive });
  setHost(host);
  await host.register({
    id: "emoji",
    setup: (ctx) => ctx.provide("emoji", partialService<Services["emoji"]>({ source })),
  });
});
afterEach(() => host.stop());

test("a custom emoji inserted before the list loads shows its image once it arrives", async () => {
  const quill = new Quill(document.createElement("div"));
  quill.insertEmbed(0, "emoji", { name: "partyparrot" });
  const node = () => quill.root.querySelector<HTMLElement>(".bk-composer-emoji");
  expect(node()?.textContent).toContain(":partyparrot:");
  deliver({
    aliases: new Map(),
    urls: new Map([["partyparrot", "https://emoji.test/parrot.gif"]]),
  });
  await Bun.sleep(0);
  expect(node()?.querySelector("img")?.src).toBe("https://emoji.test/parrot.gif");
  expect(node()?.textContent).not.toContain(":partyparrot:");
  expect(quill.getContents().ops[0]?.insert).toEqual({ emoji: { name: "partyparrot" } });
});
