import { service } from "@slock/core/solid";
import type { MessageHeaderProps } from "@slock/plugins/messages/client/api";
import { AvatarStack, Icon } from "@slock/ui";
import { Show } from "solid-js";
import HuddlePeek from "./HuddlePeek";
import { knownUsers } from "./people";
import "./HuddleButton.css";

const dms = service("dms");
const huddles = service("huddles");
const users = service("users");

export default function HuddleButton(props: MessageHeaderProps) {
  const live = () => huddles.rooms.in(props.id);
  const joined = () => huddles.call.active()?.channelId === props.id;
  const canHuddle = () => {
    const userId = dms.dmById(props.id)?.userId;
    return !userId || (userId !== users.currentUserId() && !users.userById(userId)?.isBot);
  };
  return (
    <Show when={canHuddle()}>
      <HuddlePeek align="end" channelId={props.id}>
        {(toggle) => (
          <button
            class={[
              "huddle-header-btn btn-reset icon-btn icon-action",
              { active: joined(), live: !!live() },
            ]}
            onClick={toggle}
            type="button"
          >
            <Show when={live()}>
              {(huddle) => (
                <>
                  <AvatarStack max={3} size="small" users={knownUsers(huddle().participantIds)} />
                  <span>{huddle().participantIds.length}</span>
                </>
              )}
            </Show>
            <Icon name={joined() ? "headphones-filled" : "headphones"} size={16} />
          </button>
        )}
      </HuddlePeek>
    </Show>
  );
}
