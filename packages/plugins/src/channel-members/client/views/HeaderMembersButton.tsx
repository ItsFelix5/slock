import { service } from "@slock/core/solid";
import type { MessageHeaderProps } from "@slock/plugins/messages/client/api";
import { Icon } from "@slock/ui";
import { Show } from "solid-js";
import { createHeadcount } from "../headcount";
import "./HeaderMembersButton.css";
import "./OnlineCount.css";

const channelDetails = service("channel-details");
const dms = service("dms");

type Props = MessageHeaderProps & { showMembers: boolean; showOnline: boolean };

export default function HeaderMembersButton(props: Props) {
  const headcount = createHeadcount(() => (props.kind === "channel" ? props.id : undefined), {
    exactOnly: true,
    listed: () => props.showOnline,
  });
  const peopleCount = () => {
    if (props.kind === "channel") return headcount.counts()?.people;
    const others = dms.dmById(props.id)?.memberIds;
    return others && others.length + 1;
  };
  return (
    <Show when={peopleCount() !== undefined}>
      <button
        class="channel-header-members-btn btn-reset icon-btn icon-action"
        onClick={() => channelDetails.openChannelDetails(props.id, "members")}
        type="button"
      >
        <Icon name="user-groups" size={16} />
        <Show when={props.showMembers}>
          <span>{peopleCount()}</span>
        </Show>
        <Show when={props.showOnline && headcount.exactOnline() !== undefined}>
          <span class="channel-online-count">{headcount.exactOnline()}</span>
        </Show>
      </button>
    </Show>
  );
}
