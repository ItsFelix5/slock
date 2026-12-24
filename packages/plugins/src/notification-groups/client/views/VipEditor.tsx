import { service } from "@slock/core/solid";
import ComposeUserPicker from "@slock/plugins/composer/client/api/pickers/ComposeUserPicker";
import { AddRowButton, InlineFeedback } from "@slock/ui";
import { createSignal, Show } from "solid-js";
import MemberList from "./MemberList";
import { userLabel } from "./memberText";

const groups = service("notification-groups");
const feedback = service("feedback");

export default function VipEditor() {
  const [picking, setPicking] = createSignal(false);

  return (
    <>
      <MemberList
        items={groups.vipUserIds().map((id) => ({
          label: userLabel(id),
          pending: groups.isVipPending(id),
        }))}
        onRemove={(index) => {
          const id = groups.vipUserIds()[index];
          if (id) void groups.setVip(id, false);
        }}
      />
      <InlineFeedback feedback={feedback.get("vips")} />
      <Show
        fallback={
          <div class="disclosure-action">
            <AddRowButton icon="plus" label="Add person" onClick={() => setPicking(true)} />
          </div>
        }
        when={picking()}
      >
        <div class="disclosure-picker">
          <ComposeUserPicker
            excludeUserIds={groups.vipUserIds()}
            onClose={() => setPicking(false)}
            onSelect={(id) => {
              void groups.setVip(id, true);
              setPicking(false);
            }}
          />
        </div>
      </Show>
    </>
  );
}
