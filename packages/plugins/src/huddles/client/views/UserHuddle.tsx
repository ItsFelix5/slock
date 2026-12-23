import { service } from "@slock/core/solid";
import type { ProfileMetaProps } from "@slock/plugins/profile/client/api";
import { Button } from "@slock/ui";
import { Show } from "solid-js";

const huddles = service("huddles");
const titles = service("titles");

export default function UserHuddle(props: ProfileMetaProps) {
  return (
    <Show when={huddles.rooms.channelOf(props.user.id)}>
      {(channelId) => (
        <p class="user-profile-meta text-muted text-sm flex-align-center gap-sm">
          In a huddle in {titles.label(channelId())}
          <Button onClick={() => void huddles.enter(channelId())} size="sm" variant="primary">
            Join
          </Button>
        </p>
      )}
    </Show>
  );
}
