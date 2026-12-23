import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { createEmojiSource } from "@slock/blockkit";
import { createHost } from "@slock/core";
import { setHost, solidReactive } from "@slock/core/solid";
import type { Services } from "@slock/core/types";
import { provideUi } from "@slock/ui";
import { flush } from "solid-js";
import { createEmojiIndex } from "../../../../packages/plugins/src/emoji/client/api/emojiSearch";
import {
  createFakeEnv,
  inRoot,
  partialService,
  trackSolidDiagnostics,
} from "../../../support/core";
import { mount, unmountAll } from "../../../support/dom";

let host: ReturnType<typeof createHost>;
let index: ReturnType<typeof createEmojiIndex>;
let findings: () => string[];
let disposeIndex: () => void;

const uses: Record<string, number> = { "+1": 2, tada: 4, thumbsup: 3 };

beforeEach(async () => {
  findings = trackSolidDiagnostics();
  host = createHost({ env: createFakeEnv(), reactive: solidReactive });
  setHost(host);
  await host.register({
    id: "prefs",
    setup: (ctx) =>
      ctx.provide(
        "prefs",
        partialService<Services["prefs"]>({
          emojiUseScore: (name) => uses[name] ?? 0,
          usedEmojiNames: () => Object.keys(uses),
        }),
      ),
  });
  await host.register({ id: "ui", setup: provideUi });
  const source = createEmojiSource(() =>
    Promise.resolve({
      aliases: new Map([
        ["birb", "partyparrot"],
        ["yep", "thumbsup"],
      ]),
      urls: new Map([
        ["birb", "/parrot.gif"],
        ["partyparrot", "/parrot.gif"],
      ]),
    }),
  );
  ({ value: index, dispose: disposeIndex } = inRoot(() => createEmojiIndex(source)));
  await host.register({ id: "emoji", setup: (ctx) => ctx.provide("emoji", index) });
  await source.load();
  flush();
});

afterEach(async () => {
  unmountAll();
  disposeIndex();
  await host.stop();
});

const found = (query: string) =>
  index.searchEmoji(query).map(({ entry, matched }) => [entry.name, matched]);

describe("emoji index", () => {
  test("aliases find the real emoji and are never listed on their own", () => {
    expect(found("birb")[0]).toEqual(["partyparrot", "birb"]);
    expect(found("yep")[0]).toEqual(["+1", "yep"]);
    expect(found("thumbsup")[0]).toEqual(["+1", "thumbsup"]);
    const listed = index.allEmojiEntries().map(({ name }) => name);
    expect(listed).not.toContain("birb");
    expect(new Set(listed).size).toBe(listed.length);
  });

  test("uses of an alias count for the real emoji", () => {
    expect(index.frequentEmoji().map(({ name }) => name)).toEqual(["+1", "tada"]);
  });

  test("custom emoji come after the standard ones", () => {
    const names = index.allEmojiEntries().map(({ name }) => name);
    expect(names[0]).toBe("grinning");
    expect(names.at(-1)).toBe("partyparrot");
  });
});

describe("emoji picker", () => {
  async function open(existingReactions?: { mine: boolean; name: string }[]) {
    const { default: EmojiPicker } = await import(
      "../../../../packages/plugins/src/emoji/client/api/EmojiPicker"
    );
    const picked: string[] = [];
    let closed = 0;
    const view = mount(() => (
      <EmojiPicker
        existingReactions={existingReactions}
        onClose={() => closed++}
        onSelect={(name) => picked.push(name)}
      />
    ));
    flush();
    const input = view.querySelector("input");
    if (!input) throw new Error("no search box");
    input.focus();
    return {
      closed: () => closed,
      picked,
      preview: () => view.querySelector(".emoji-picker-preview-names")?.textContent,
      press(key: string, modifiers: KeyboardEventInit = {}) {
        const event = new KeyboardEvent("keydown", {
          bubbles: true,
          cancelable: true,
          key,
          ...modifiers,
        });
        input.dispatchEvent(event);
        flush();
        return event.defaultPrevented;
      },
      type(value: string) {
        input.value = value;
        input.dispatchEvent(new InputEvent("input", { bubbles: true }));
        flush();
      },
    };
  }

  test("ctrl and arrow stays with the text caret", async () => {
    const picker = await open();
    picker.type("party parrot");
    const before = picker.preview();
    expect(picker.press("ArrowLeft", { ctrlKey: true })).toBe(false);
    expect(picker.press("ArrowLeft")).toBe(false);
    expect(picker.preview()).toBe(before);
  });

  test("searching an alias picks the real emoji and closes", async () => {
    const picker = await open();
    picker.type("birb");
    expect(picker.preview()).toBe(":partyparrot: :birb:");
    picker.press("Enter");
    expect(picker.picked).toEqual(["partyparrot"]);
    expect(picker.closed()).toBe(1);
    expect(findings()).toEqual([]);
  });

  test("arrows walk the grid while the search box keeps focus", async () => {
    const picker = await open();
    expect(picker.preview()).toStartWith(":+1:");
    picker.press("ArrowRight");
    expect(picker.preview()).toStartWith(":tada:");
    picker.press("ArrowLeft");
    expect(picker.preview()).toStartWith(":+1:");
    picker.press("ArrowDown");
    expect(picker.preview()).not.toStartWith(":+1:");
    picker.press("ArrowUp");
    expect(picker.preview()).toStartWith(":+1:");
    expect(document.activeElement?.tagName).toBe("INPUT");
  });

  test("shift and enter keeps a reaction picker open", async () => {
    const picker = await open([{ mine: true, name: "wave" }]);
    expect(picker.preview()).toStartWith(":wave:");
    picker.press("Enter", { shiftKey: true });
    expect(picker.picked).toEqual(["wave"]);
    expect(picker.closed()).toBe(0);
  });
});
