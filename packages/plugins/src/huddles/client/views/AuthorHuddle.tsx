import { service } from "@slock/core/solid";
import type { MessageBadgeProps } from "@slock/plugins/messages/client/api";
import { Icon } from "@slock/ui";
import { Show } from "solid-js";
import HuddlePeek from "./HuddlePeek";
import "./AuthorHuddle.css";

const huddles = service("huddles");

export default function AuthorHuddle(props: MessageBadgeProps) {
  const channelId = () => props.message.userId && huddles.rooms.channelOf(props.message.userId);
  return (
    <Show when={channelId()}>
      {(id) => (
        <HuddlePeek channelId={id()}>
          {(toggle) => (
            <button
              class="author-huddle btn-reset flex-align-center"
              onClick={toggle}
              type="button"
            >
              <Icon name="headphones-filled" size={12} />
            </button>
          )}
        </HuddlePeek>
      )}
    </Show>
  );
}
