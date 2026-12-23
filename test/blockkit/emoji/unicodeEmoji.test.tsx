import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { flush } from "solid-js";
import EmojiText from "../../../packages/blockkit/src/emoji/EmojiText";
import {
  createEmojiSource,
  EmojiSourceContext,
} from "../../../packages/blockkit/src/emoji/emojiSource";
import { mount, unmountAll } from "../../support/dom";
import { startFakeEnv } from "../../ui/fakeEnv";

let fake: Awaited<ReturnType<typeof startFakeEnv>>;

beforeEach(async () => {
  fake = await startFakeEnv();
});
afterEach(() => {
  unmountAll();
  fake.stop();
});

function emptySource() {
  return createEmojiSource(() =>
    Promise.resolve({ aliases: new Map<string, string>(), urls: new Map<string, string>() }),
  );
}

function hover(host: HTMLElement) {
  const anchor = host.querySelector(".tooltip-anchor");
  if (!anchor) throw new Error("no tooltip anchor rendered");
  anchor.dispatchEvent(new MouseEvent("mouseenter"));
}

describe("unicode emoji", () => {
  test("hovering shows a large preview with the :name:", async () => {
    const source = emptySource();
    await source.load();
    const host = mount(() => (
      <EmojiSourceContext value={source}>
        <EmojiText text=":smile:" />
      </EmojiSourceContext>
    ));
    expect(document.querySelector(".emoji-preview")).toBeNull();
    hover(host);
    fake.env.advance(350);
    flush();
    expect(document.querySelector(".emoji-preview-caption")?.textContent).toBe(":smile:");
    expect(document.querySelector(".emoji-preview-glyph")?.textContent).toBe("😄");
  });

  test("noPreview never opens one", async () => {
    const source = emptySource();
    await source.load();
    const host = mount(() => (
      <EmojiSourceContext value={source}>
        <EmojiText noPreview text=":smile:" />
      </EmojiSourceContext>
    ));
    hover(host);
    fake.env.advance(350);
    flush();
    expect(document.querySelector(".emoji-preview")).toBeNull();
  });

  test("leaves unknown names as text, hex-looking ones included", async () => {
    const source = createEmojiSource(() =>
      Promise.resolve({ aliases: new Map<string, string>(), urls: new Map<string, string>() }),
    );
    await source.load();
    const text = ":isn'tanemoji: :cafe: 10:2024:00";
    const host = mount(() => (
      <EmojiSourceContext value={source}>
        <EmojiText text={text} />
      </EmojiSourceContext>
    ));
    expect(host.textContent).toBe(text);
  });
});
