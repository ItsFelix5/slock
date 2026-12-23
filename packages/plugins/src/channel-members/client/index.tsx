import type { Setup } from "@slock/core";
import { lazyChunk } from "@slock/core/solid";
import { definePluginSettings } from "@slock/plugins/plugins/client/api";
import { gatewayHandler } from "@slock/plugins/realtime/client/api";
import { ifPresent, parseChannelId, parseUserId } from "@slock/slack";
import { Show } from "solid-js";
import { forgetPerson, refreshHeadcount } from "./headcount";
import HeaderMembersButton from "./views/HeaderMembersButton";

const MembersTab = lazyChunk(() => import("./views/MembersTab"));

const setup: Setup = (ctx) => {
  const setting = definePluginSettings(ctx, {
    memberCount: { default: true, label: "Member count in header" },
    onlineCount: { default: true, label: "Online count in header" },
  });
  const showMembers = setting("memberCount");
  const showOnline = setting("onlineCount");
  ctx.add(
    "messages.header",
    (props) => (
      <HeaderMembersButton {...props} showMembers={showMembers()} showOnline={showOnline()} />
    ),
    { order: 20 },
  );
  ctx.add(
    "realtime.handler",
    gatewayHandler(["member_joined_channel", "member_left_channel"], (event) => {
      const id = ifPresent(parseChannelId, event.channel);
      if (!id) return;
      const gone = event.type === "member_left_channel" && ifPresent(parseUserId, event.user);
      if (gone) forgetPerson(id, gone);
      refreshHeadcount(id);
    }),
  );
  ctx.add(
    "channel-details.tab",
    {
      count: (details) => details.memberCount,
      id: "members",
      label: "Members",
      view: (props) => (
        <Show keyed when={props.channelId}>
          {(channelId) => (
            <MembersTab
              channelId={channelId}
              channelName={props.channelName}
              groupChat={props.groupChat}
              onMembersChanged={props.refetch}
            />
          )}
        </Show>
      ),
    },
    { order: 10 },
  );
};

export default setup;
