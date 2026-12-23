import type { ChannelId, MemberPermissionsPatch } from "@slock/types";
import { For, Show } from "solid-js";
import { memberPermissions, savingPermissions } from "../store";
import SettingsLoadError from "./SettingsLoadError";
import SwitchRow from "./SwitchRow";

const FIELDS: {
  allowed: (permissions: Required<MemberPermissionsPatch>) => boolean;
  label: string;
  patch: (allowed: boolean) => MemberPermissionsPatch;
}[] = [
  {
    allowed: (permissions) => permissions.invite,
    label: "Only channel managers can invite people",
    patch: (allowed) => ({ invite: allowed }),
  },
  {
    allowed: (permissions) => permissions.setTopic,
    label: "Only channel managers can change the topic",
    patch: (allowed) => ({ setTopic: allowed }),
  },
  {
    allowed: (permissions) => permissions.setPurpose,
    label: "Only channel managers can change the description",
    patch: (allowed) => ({ setPurpose: allowed }),
  },
];

export default function MemberPermissions(props: { channelId: ChannelId }) {
  const state = memberPermissions.state(() => props.channelId);
  const canEdit = () => !!state().data && !savingPermissions.pending(props.channelId);

  return (
    <div class="settings-section">
      <div class="settings-section-title">Member permissions</div>
      <Show when={state().error}>
        <SettingsLoadError
          error={state().error}
          message="Member permissions couldn't be loaded."
          onRetry={() => void memberPermissions.refresh(props.channelId).catch(() => {})}
        />
      </Show>
      <For each={FIELDS}>
        {(field) => {
          const restricted = () => {
            const { data } = state();
            return !!data && !field.allowed(data);
          };
          return (
            <SwitchRow
              checked={restricted()}
              disabled={!canEdit()}
              label={field.label}
              onChange={(next) =>
                void savingPermissions.run({
                  channelId: props.channelId,
                  patch: field.patch(!next),
                })
              }
            />
          );
        }}
      </For>
    </div>
  );
}
