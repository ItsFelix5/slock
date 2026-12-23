import { EmojiText } from "@slock/blockkit";
import { service } from "@slock/core/solid";
import { IconButton, Menu, MenuItem } from "@slock/ui";
import { createSignal, For, Show } from "solid-js";

const huddles = service("huddles");

const RAISED_HAND = "raised_hand";

const STICKERS = [
  { emoji: RAISED_HAND, label: "Raise hand" },
  { emoji: "+1", label: "Yes" },
  { emoji: "-1", label: "No" },
  { emoji: "coffee", label: "Be right back" },
  { emoji: "headphones", label: "Listening" },
  { emoji: "white_check_mark", label: "Done" },
];

export default function StickerMenu() {
  const { call } = huddles;
  const [open, setOpen] = createSignal(false);
  const current = call.sticker;
  const choose = (emoji: string) => {
    setOpen(false);
    call.setSticker(current() === emoji ? undefined : emoji);
  };
  return (
    <>
      <button
        class={["huddle-control btn-reset icon-btn icon-action lg", { active: !!current() }]}
        onClick={() => choose(current() ?? RAISED_HAND)}
        type="button"
      >
        <EmojiText text={`:${current() || RAISED_HAND}:`} />
      </button>
      <Menu
        onClose={() => setOpen(false)}
        open={open()}
        panelClass="menu-panel"
        placement="top"
        trigger={
          <IconButton
            class="huddle-control-caret"
            icon="caret-up"
            iconSize={12}
            onClick={() => setOpen(!open())}
          />
        }
      >
        <For each={STICKERS}>
          {({ emoji, label }) => (
            <MenuItem leading={<EmojiText text={`:${emoji}:`} />} onClick={() => choose(emoji)}>
              {label}
              <Show when={current() === emoji}>
                <span class="menu-item-check">On</span>
              </Show>
            </MenuItem>
          )}
        </For>
      </Menu>
    </>
  );
}
