import { formatTimeFromMs } from "@slock/core";
import type { ProfileMetaProps } from "@slock/plugins/profile/client/api";
import { Errored, Loading, Show } from "solid-js";
import { userDnd } from "./queries";

export default function UserDnd(props: ProfileMetaProps) {
  const until = userDnd.use(() => (props.user.isBot ? undefined : props.user.id));
  return (
    <Errored fallback={null}>
      <Loading>
        <Show when={until()}>
          {(paused) => (
            <p class="user-profile-meta text-muted text-sm">
              Notifications paused until {formatTimeFromMs(paused())}
            </p>
          )}
        </Show>
      </Loading>
    </Errored>
  );
}
