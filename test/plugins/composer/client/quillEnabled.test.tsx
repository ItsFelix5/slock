import { afterEach, beforeAll, expect, test } from "bun:test";
import type { JSX } from "@solidjs/web";
import { render } from "@solidjs/web";
import { createSignal, flush } from "solid-js";
import MrkdwnComposer from "../../../../packages/plugins/src/composer/client/api/MrkdwnComposer";
import RichTextInput from "../../../../packages/plugins/src/composer/client/views/RichTextInput";
import { bootComposerHost, settle } from "./composerHarness";

beforeAll(bootComposerHost);

const disposers: (() => void)[] = [];

afterEach(() => {
  for (const dispose of disposers.splice(0)) dispose();
  document.body.replaceChildren();
});

async function mount(view: (disabled: () => boolean) => JSX.Element) {
  const [disabled, setDisabled] = createSignal(false);
  const host = document.createElement("div");
  document.body.append(host);
  disposers.push(render(() => view(disabled), host));
  await settle();
  const root = host.querySelector(".rich-editor");
  if (!root) throw new Error("editor did not mount");
  return {
    quill: { isEnabled: () => root.getAttribute("contenteditable") !== "false" },
    setDisabled(value: boolean) {
      setDisabled(value);
      flush();
    },
  };
}

test("the mrkdwn composer follows its disabled prop", async () => {
  const { quill, setDisabled } = await mount((disabled) => (
    <MrkdwnComposer disabled={disabled()} id="test" onInput={() => {}} value="" />
  ));
  expect(quill.isEnabled()).toBe(true);
  setDisabled(true);
  expect(quill.isEnabled()).toBe(false);
  setDisabled(false);
  expect(quill.isEnabled()).toBe(true);
});

test("the rich text input follows its disabled prop", async () => {
  const { quill, setDisabled } = await mount((disabled) => (
    <RichTextInput disabled={disabled()} onChange={() => {}} />
  ));
  expect(quill.isEnabled()).toBe(true);
  setDisabled(true);
  expect(quill.isEnabled()).toBe(false);
});
