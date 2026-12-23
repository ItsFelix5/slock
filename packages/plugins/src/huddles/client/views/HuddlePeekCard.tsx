import { service } from "@slock/core/solid";
import type { ChannelId } from "@slock/types";
import { Button, createClock, formatDuration } from "@slock/ui";
import { Show } from "solid-js";
import HuddlePeekDevices from "./HuddlePeekDevices";
import HuddlePeekPeople from "./HuddlePeekPeople";
import { createLobby } from "./lobby";

const huddles = service("huddles");
const titles = service("titles");

export default function HuddlePeekCard(props: { channelId: ChannelId; close: () => void }) {
  const now = createClock(1000);
  const lobby = createLobby(props.channelId);
  const live = () => huddles.rooms.in(props.channelId);
  const joined = () => huddles.call.active()?.channelId === props.channelId;
  const seconds = () => {
    const startedAt = live()?.startedAt;
    return startedAt && (now() - startedAt) / 1000;
  };
  const act = (run: () => void) => () => {
    props.close();
    run();
  };

  return (
    <>
      <div class="flex-align-center gap-md">
        <span class="title-sm truncate grow">{live()?.topic || titles.label(props.channelId)}</span>
        <Show when={seconds()}>
          {(value) => <span class="meta-dim tabular-nums">{formatDuration(value())}</span>}
        </Show>
      </div>
      <Show when={live()?.participantIds.length}>
        <HuddlePeekPeople ids={live()?.participantIds ?? []} />
      </Show>
      <Show when={lobby.devices()}>
        {(found) => <HuddlePeekDevices devices={found()} lobby={lobby} />}
      </Show>
      <div class="huddle-peek-actions flex-align-center gap-sm">
        <Show when={joined()}>
          <Button onClick={act(huddles.leave)} size="sm" variant="danger">
            Leave
          </Button>
        </Show>
        <Button
          onClick={act(() => void huddles.enter(props.channelId, lobby.choices()))}
          size="sm"
          variant={joined() ? "secondary" : "primary"}
        >
          {joined() ? "Open" : live() ? "Join" : "Start huddle"}
        </Button>
      </div>
    </>
  );
}
