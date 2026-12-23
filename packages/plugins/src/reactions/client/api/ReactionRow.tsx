import { EmojiPreview, EmojiText } from "@slock/blockkit";
import { lazyChunk, service } from "@slock/core/solid";
import type { Reaction } from "@slock/types";
import { AvatarStack, Icon, Tooltip, useContextMenu } from "@slock/ui";
import { createMemo, createSignal, For, Show } from "solid-js";
import ReactorMenu from "../views/ReactorMenu";
import { reactorNames, reactorUser } from "./reactors";
import "./ReactionRow.css";

const usersStore = service("users");

const FloatingEmojiPicker = lazyChunk(
  () => import("@slock/plugins/emoji/client/api/FloatingEmojiPicker"),
);

export default function ReactionRow(props: {
  feedbackKey?: string;
  reactions: Reaction[];
  onToggle: (name: string) => void;
  allowAdd?: boolean;
  readOnly?: boolean;
}) {
  const [pickerOpen, setPickerOpen] = createSignal(false);
  let addButtonRef: HTMLButtonElement | undefined;

  const existingReactions = createMemo(() => {
    const me = usersStore.currentUserId();
    return props.reactions.map((r) => ({
      mine: !!me && r.users.includes(me),
      name: r.name,
    }));
  });

  return (
    <div class="reaction-row">
      <For each={props.reactions} keyed={(reaction) => reaction.name}>
        {(r) => {
          const mine = createMemo(() => {
            const me = usersStore.currentUser();
            return !!me && r().users.includes(me.id);
          });
          const ctxMenu = useContextMenu();

          return (
            <>
              <Tooltip
                content={
                  <EmojiPreview
                    caption={`${reactorNames(r().users)} reacted with :${r().name}:`}
                    name={r().name}
                  />
                }
              >
                <button
                  class={["reaction-pill btn-reset flex-align-center", { mine: mine() }]}
                  disabled={props.readOnly}
                  onClick={(e) => {
                    e.stopPropagation();
                    props.onToggle(r().name);
                  }}
                  onContextMenu={(e) => ctxMenu.open(e)}
                  type="button"
                >
                  <EmojiText noPreview text={`:${r().name}:`} />
                  <span class="reaction-count">{r().count}</span>
                  <AvatarStack users={r().users.slice(0, 3).map(reactorUser)} />
                </button>
              </Tooltip>
              <ReactorMenu feedbackKey={props.feedbackKey} menu={ctxMenu} reaction={r()} />
            </>
          );
        }}
      </For>
      <Show when={props.allowAdd}>
        <button
          aria-label="Add a reaction"
          class="reaction-pill btn-reset flex-center"
          onClick={() => setPickerOpen(!pickerOpen())}
          ref={addButtonRef}
          type="button"
        >
          <Icon name="add-reaction" size={16} />
        </button>
        <Show when={pickerOpen()}>
          <FloatingEmojiPicker
            anchor={() => addButtonRef}
            existingReactions={existingReactions()}
            onClose={() => setPickerOpen(false)}
            onSelect={props.onToggle}
            open
          />
        </Show>
      </Show>
    </div>
  );
}
