import { service } from "@slock/core/solid";
import type { Pane } from "@slock/ui";
import { AvatarStack, Button, PanelHeader } from "@slock/ui";
import { createSignal, Show } from "solid-js";
import type { HuddlePaneContent } from "../api";
import Captions from "./Captions";
import Controls from "./Controls";
import HuddleTitle from "./HuddleTitle";
import { knownUsers } from "./people";
import Stage from "./Stage";
import "./HuddlePane.css";

const huddles = service("huddles");
const view = service("shell.view");

export default function HuddlePane(props: { pane: Pane<HuddlePaneContent> }) {
  const { call, rooms } = huddles;
  const { channelId } = props.pane.content;
  const [entering, setEntering] = createSignal(false);
  const active = () => call.active()?.channelId === channelId;
  const live = () => rooms.in(channelId);
  const join = async () => {
    setEntering(true);
    await huddles.enter(channelId);
    setEntering(false);
  };
  return (
    <div class="huddle-pane flex-col size-full" data-pane={props.pane.id}>
      <PanelHeader canClose={view.canCloseTile()} onClose={() => view.closeTile(props.pane.id)}>
        <HuddleTitle channelId={channelId} />
      </PanelHeader>
      <Show
        fallback={
          <div class="huddle-lobby flex-col">
            <Show fallback={<p class="text-muted">Nobody's here yet</p>} when={live()}>
              {(huddle) => (
                <div class="flex-col flex-align-center gap-sm">
                  <AvatarStack
                    max={8}
                    size="large"
                    total={huddle().participantIds.length}
                    users={knownUsers(huddle().participantIds)}
                  />
                  <p class="huddle-lobby-count text-muted tabular-nums">
                    {huddle().participantIds.length} here
                  </p>
                </div>
              )}
            </Show>
            <Button disabled={entering()} onClick={() => void join()} size="lg" variant="primary">
              {live() ? "Join" : "Start huddle"}
            </Button>
          </div>
        }
        when={active()}
      >
        <Stage />
        <Show when={call.captions()}>
          <Captions />
        </Show>
        <Controls channelId={channelId} />
      </Show>
    </div>
  );
}
