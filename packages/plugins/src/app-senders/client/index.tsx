import type { Setup } from "@slock/core";
import { service } from "@slock/core/solid";
import { definePluginSettings } from "@slock/plugins/plugins/client/api";
import { RELAY_BOT_ID } from "@slock/slack";
import { senderApp, trustedIdsOf } from "./senderApp";
import AppSenderBadge from "./views/AppSenderBadge";

const setup: Setup = (ctx) => {
  const { userById } = service("users");
  const setting = definePluginSettings(ctx, {
    hideFooter: { default: true, label: "Hide the “Sent using” footer" },
    showAvatar: { default: true, label: "Show the app picture on the badge" },
    trusted: { default: RELAY_BOT_ID, label: "Trusted app ids" },
  });
  const trusted = trustedIdsOf(setting("trusted"));
  const showAvatar = setting("showAvatar");
  const hideFooter = setting("hideFooter");

  ctx.add("messages.authorBadge", (props) => (
    <AppSenderBadge
      channelId={props.channelId}
      message={props.message}
      showAvatar={showAvatar()}
      trusted={trusted()}
    />
  ));
  ctx.add("messages.hiddenTail", (msg, blocks) => {
    if (!hideFooter()) return 0;
    const app = senderApp(msg, blocks, userById, trusted());
    return app && !app.trusted ? app.footerBlocks : 0;
  });
};

export default setup;
