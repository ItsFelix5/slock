import { EmojiSourceContext } from "@slock/blockkit";
import type { Setup } from "@slock/core";
import { gatewayHandler } from "@slock/plugins/realtime/client/api";
import { createCustomEmojiSource } from "./api/customEmojiSource";
import { emojiAutoconvert } from "./api/emojiAutoconvert";
import { createEmojiIndex } from "./api/emojiSearch";
import { PICKER_SHORTCUTS } from "./pickerShortcuts";

const setup: Setup = (ctx) => {
  const source = createCustomEmojiSource();
  ctx.provide("emoji", createEmojiIndex(source));
  requestAnimationFrame(() => requestAnimationFrame(() => void source.load()));
  ctx.add("realtime.handler", gatewayHandler(["emoji_changed"], source.apply));
  ctx.add("composer.editor", emojiAutoconvert);
  ctx.add("shell.provider", (props) => (
    <EmojiSourceContext value={source}>{props.children}</EmojiSourceContext>
  ));
  ctx.onCleanup(ctx.get("ui").shortcuts.declare(Object.values(PICKER_SHORTCUTS)));
};

export default setup;
