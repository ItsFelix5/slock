import { service, usePoint } from "@slock/core/solid";
import type { MessageAction, MessageSurface } from "@slock/plugins/messages/client/api";
import type { ChannelId } from "@slock/types";
import { Icon, IconButton, Switch } from "@slock/ui";
import { createMemo, For, Show } from "solid-js";
import "./MessageActionsSettings.css";

const config = service("message-actions");

function SurfaceSwitch(props: {
  action: MessageAction;
  channelId?: ChannelId;
  surface: MessageSurface;
}) {
  const available = () =>
    !!props.action[props.surface] &&
    (props.surface !== "tile" || config.placed(props.action, "menu", props.channelId));
  return (
    <span class="message-actions-cell">
      <Switch
        checked={available() && config.placed(props.action, props.surface, props.channelId)}
        disabled={!available()}
        onChange={(value) => config.setPlaced(props.action, props.surface, value, props.channelId)}
      />
    </span>
  );
}

export default function ActionTable(props: { channelId?: ChannelId }) {
  const actions = usePoint("messages.action");
  const rows = createMemo(() => config.ordered(actions()));
  return (
    <div class="message-actions-table">
      <div class="message-actions-row message-actions-head">
        <span class="message-actions-name">Action</span>
        <span class="message-actions-cell">Hover</span>
        <span class="message-actions-cell">Menu</span>
        <span class="message-actions-cell">Tile</span>
        <Show when={!props.channelId}>
          <span class="message-actions-move" />
        </Show>
      </div>
      <For each={rows()}>
        {(action, index) => (
          <div class="message-actions-row">
            <span class="message-actions-name flex-align-center">
              <Icon name={action.icon} size={15} />
              <span class="truncate">{action.label}</span>
            </span>
            <SurfaceSwitch action={action} channelId={props.channelId} surface="bar" />
            <SurfaceSwitch action={action} channelId={props.channelId} surface="menu" />
            <SurfaceSwitch action={action} channelId={props.channelId} surface="tile" />
            <Show when={!props.channelId}>
              <span class="message-actions-move flex-align-center">
                <IconButton
                  disabled={index() === 0}
                  icon="arrow-up"
                  onClick={() => config.move(rows(), action.id, -1)}
                  size="sm"
                />
                <IconButton
                  disabled={index() === rows().length - 1}
                  icon="arrow-down"
                  onClick={() => config.move(rows(), action.id, 1)}
                  size="sm"
                />
              </span>
            </Show>
          </div>
        )}
      </For>
    </div>
  );
}
