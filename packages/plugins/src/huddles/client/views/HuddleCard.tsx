import { service } from "@slock/core/solid";
import type { ChannelId, Huddle } from "@slock/types";
import { AvatarStack, Button, createClock, formatDuration, Icon } from "@slock/ui";
import { createEffect, Show, untrack } from "solid-js";
import { knownUsers, userName } from "./people";
import "./HuddleCard.css";

const huddles = service("huddles");
const users = service("users");

export default function HuddleCard(props: { channelId: ChannelId; huddle: Huddle; time: string }) {
  const now = createClock(1000);
  const { call, rooms } = huddles;
  const live = () => {
    const current = rooms.in(props.channelId);
    return current?.id === props.huddle.id ? current : undefined;
  };
  const joined = () => !!live() && call.active()?.channelId === props.channelId;
  const people = () => live()?.participantIds ?? props.huddle.pastParticipantIds;
  const seconds = () => {
    const { endedAt, startedAt } = props.huddle;
    if (!startedAt) return;
    return ((live() ? now() : (endedAt ?? startedAt)) - startedAt) / 1000;
  };
  const title = () => {
    if (joined()) return "You're in this huddle";
    if (!live()) return "Huddle ended";
    const { creatorId } = props.huddle;
    if (creatorId === users.currentUserId()) return "You started a huddle";
    return `${(creatorId && userName(creatorId)) || "Someone"} started a huddle`;
  };

  createEffect(
    () => ({ channelId: props.channelId, huddle: props.huddle }),
    ({ channelId, huddle }) => void untrack(() => huddles.noticeRoom(channelId, huddle)),
  );

  return (
    <>
      <div class="message-system-icon" />
      <div class={["huddle-card flex-align-center gap-md", { live: !!live() }]}>
        <span class="huddle-card-icon flex-center">
          <Icon name={live() ? "headphones-filled" : "headphones"} size={18} />
        </span>
        <div class="huddle-card-text">
          <span class="huddle-card-title truncate">{title()}</span>
          <span class="flex-align-center gap-sm text-muted text-sm tabular-nums">
            <Show when={people().length}>
              <AvatarStack
                max={4}
                size="tiny"
                total={people().length}
                users={knownUsers(people())}
              />
            </Show>
            <Show when={live()}>{people().length} here</Show>
            <Show when={seconds()}>{(value) => <span>{formatDuration(value())}</span>}</Show>
          </span>
        </div>
        <Show when={live()}>
          <Button
            onClick={() => void huddles.enter(props.channelId)}
            size="sm"
            variant={joined() ? "secondary" : "primary"}
          >
            {joined() ? "Open" : "Join"}
          </Button>
        </Show>
        <Show when={joined()}>
          <Button onClick={() => huddles.leave()} size="sm" variant="danger">
            Leave
          </Button>
        </Show>
        <span class="huddle-card-time meta-dim">{props.time}</span>
      </div>
    </>
  );
}
