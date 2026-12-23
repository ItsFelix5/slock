import type { ChannelId } from "@slock/types";
import ChannelDangerZone from "./ChannelDangerZone";
import ChannelPostingPermissions from "./ChannelPostingPermissions";
import ChannelRetention from "./ChannelRetention";
import MemberPermissions from "./MemberPermissions";

export default function SettingsTab(props: {
  archived: boolean;
  channelId: ChannelId;
  onChanged?: () => void;
  private: boolean;
}) {
  return (
    <>
      <ChannelPostingPermissions channelId={props.channelId} />
      <MemberPermissions channelId={props.channelId} />
      <ChannelRetention channelId={props.channelId} />
      <ChannelDangerZone
        archived={props.archived}
        channelId={props.channelId}
        onChanged={props.onChanged}
        private={props.private}
      />
    </>
  );
}
