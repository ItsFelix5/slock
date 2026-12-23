import { service } from "@slock/core/solid";
import { channelDisplayName } from "@slock/plugins/channels/client/api";
import ComposeChannelPicker from "@slock/plugins/composer/client/api/pickers/ComposeChannelPicker";
import { AddRowButton, IconButton } from "@slock/ui";
import { createSignal, For, Show } from "solid-js";
import ActionTable from "./ActionTable";
import "./MessageActionsSettings.css";

const config = service("message-actions");
const channels = service("channels");

export default function MessageActionsSettings() {
  const [adding, setAdding] = createSignal(false);
  return (
    <>
      <div class="settings-section">
        <div class="settings-section-title">Everywhere</div>
        <ActionTable />
      </div>
      <div class="settings-section">
        <div class="settings-section-title flex-between">
          Channel exceptions
          <AddRowButton icon="channel-add" label="Add channel" onClick={() => setAdding(true)} />
        </div>
        <Show when={adding()}>
          <div class="message-actions-picker">
            <ComposeChannelPicker
              excludeChannelIds={config.channelIds()}
              onClose={() => setAdding(false)}
              onSelect={(channelId) => {
                config.addChannel(channelId);
                setAdding(false);
              }}
            />
          </div>
        </Show>
        <For each={config.channelIds()}>
          {(channelId) => (
            <div class="message-actions-channel">
              <div class="flex-between">
                <span class="settings-row-label">
                  {channelDisplayName(channels.channelById(channelId), channelId)}
                </span>
                <IconButton
                  icon="close-filled"
                  iconSize={14}
                  onClick={() => config.removeChannel(channelId)}
                  size="sm"
                />
              </div>
              <ActionTable channelId={channelId} />
            </div>
          )}
        </For>
      </div>
      <AddRowButton icon="undo" label="Reset everything" onClick={config.reset} />
    </>
  );
}
