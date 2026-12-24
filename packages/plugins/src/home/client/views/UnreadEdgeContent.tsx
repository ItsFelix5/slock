import { service } from "@slock/core/solid";
import type { ChannelId, User } from "@slock/types";
import { AvatarStack } from "@slock/ui";
import { createMemo, Show } from "solid-js";

const dms = service("dms");
const users = service("users");

function dmPeople(id: ChannelId): User[] {
  const dm = dms.dmById(id);
  const ids = dm?.userId ? [dm.userId] : (dm?.memberIds ?? []);
  return ids.map((personId) => users.userById(personId)).filter((u) => u !== undefined);
}

export default function UnreadEdgeContent(props: { ids: ChannelId[] }) {
  const people = createMemo(() => props.ids.flatMap(dmPeople));
  return (
    <Show when={people().length}>
      <AvatarStack max={3} size="small" users={people()} />
    </Show>
  );
}
