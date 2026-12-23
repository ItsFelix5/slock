import { service } from "@slock/core/solid";
import { defineQuery } from "@slock/plugins/query/client/api";
import { replyError } from "@slock/slack";
import { apiGet } from "@slock/slack/client";
import type { User } from "@slock/types";
import { Show } from "solid-js";
import "./UserAccountNote.css";

const usersStore = service("users");

const teamName = defineQuery<string, string | undefined>({
  load: async (teamId, { signal }) => {
    const data = await apiGet<{ name?: string }>(`/api/teams/${teamId}`, signal);
    if (!data.ok) throw replyError(data, "team.info failed");
    return data.name;
  },
  name: "teamName",
});

function foreignTeam(user: User, viewer: User | undefined): string | undefined {
  const foreign = !user.isBot && user.teamId && viewer?.teamId && user.teamId !== viewer.teamId;
  return foreign ? user.teamId : undefined;
}

export function accountNote(
  user: User,
  viewer: User | undefined,
  team?: string,
): string | undefined {
  if (user.deactivated) return "Deactivated account";
  if (user.isExternal) return "External account";
  if (!foreignTeam(user, viewer)) return;
  return team ? `Not in this workspace (${team})` : "Not in this workspace";
}

export function UserAccountNote(props: { user: User }) {
  const viewer = () => usersStore.currentUser();
  const team = () => {
    const id = foreignTeam(props.user, viewer());
    return id ? teamName.peek(id) : undefined;
  };
  return (
    <Show when={accountNote(props.user, viewer(), team())}>
      {(note) => (
        <p class={["user-account-note", { deactivated: props.user.deactivated }]}>{note()}</p>
      )}
    </Show>
  );
}
