import { EmojiText } from "@slock/blockkit";
import { service } from "@slock/core/solid";
import { Avatar, ContextMenu, Icon, MenuItem, useContextMenu } from "@slock/ui";
import { createEffect, Show } from "solid-js";
import type { Person } from "../call/people";
import type { CallVideo } from "../call/videos";
import { userName } from "./people";
import type { TileRect } from "./stageLayout";
import "./Tile.css";
import VideoView from "./VideoView";

const huddles = service("huddles");
const users = service("users");

export default function Tile(props: {
  focused: boolean;
  onFocus: () => void;
  person: Person | undefined;
  rect: TileRect | undefined;
  video: CallVideo | undefined;
}) {
  const { call } = huddles;
  const menu = useContextMenu();
  const userId = () => props.person?.userId ?? props.video?.userId;
  const user = () => {
    const id = userId();
    return id && users.userById(id);
  };
  const screen = () => !!props.video?.screen;
  const person = () => (screen() ? undefined : props.person);
  const reaction = () => {
    const current = person();
    return current && call.reactionOf(current.attendeeId);
  };
  const sticker = () => {
    const current = person();
    return current && call.stickerOf(current.attendeeId);
  };
  const name = () => {
    const id = userId();
    if (!id) return "";
    return screen() ? `${userName(id)}'s screen` : userName(id);
  };

  createEffect(
    () => ({ height: props.rect?.height, video: props.video }),
    ({ height, video }) => {
      if (height && video && !video.local) call.setHeight(video, height * window.devicePixelRatio);
    },
  );

  return (
    <>
      <button
        class={["huddle-tile btn-reset flex-center", { speaking: !!person()?.speaking }]}
        onClick={() => props.onFocus()}
        onContextMenu={menu.open}
        style={{
          height: `${props.rect?.height ?? 0}px`,
          left: `${props.rect?.left ?? 0}px`,
          top: `${props.rect?.top ?? 0}px`,
          width: `${props.rect?.width ?? 0}px`,
        }}
        type="button"
      >
        <Show
          fallback={<Show when={user()}>{(known) => <Avatar size="large" user={known()} />}</Show>}
          when={props.video}
        >
          {(video) => (
            <VideoView
              contain={screen() || props.focused}
              mirrored={video().local && !screen()}
              stream={video().stream}
            />
          )}
        </Show>
        <Show when={reaction()}>
          {(emoji) => (
            <span class="huddle-tile-reaction">
              <EmojiText text={`:${emoji()}:`} />
            </span>
          )}
        </Show>
        <span class="huddle-tile-name flex-align-center gap-xs text-xs">
          <Show when={person()?.muted}>
            <Icon name="microphone-off-filled" size={12} />
          </Show>
          <Show when={person()?.weak}>
            <Icon name="warning-filled" size={12} />
          </Show>
          <span class="truncate">{name()}</span>
          <Show when={sticker()}>{(emoji) => <EmojiText text={`:${emoji()}:`} />}</Show>
        </span>
      </button>
      <ContextMenu onClose={menu.close} open={menu.isOpen()} x={menu.x()} y={menu.y()}>
        <Show when={person()}>
          {(target) => (
            <Show when={target().userId !== users.currentUserId() && !target().muted}>
              <MenuItem
                icon="microphone-off"
                onClick={() => {
                  menu.close();
                  call.requestMute(target().attendeeId);
                }}
              >
                Mute
              </MenuItem>
            </Show>
          )}
        </Show>
        <Show when={userId()}>
          {(id) => (
            <MenuItem
              icon="user"
              onClick={() => {
                menu.close();
                users.openUserProfile(id());
              }}
            >
              Profile
            </MenuItem>
          )}
        </Show>
      </ContextMenu>
    </>
  );
}
