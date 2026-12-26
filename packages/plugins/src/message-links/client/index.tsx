import type { Setup } from "@slock/core";
import { service } from "@slock/core/solid";
import { openLink } from "@slock/ui/linkClick";
import { createIncomingShare, followLaunches } from "./api/incomingLinks";
import { copyLinkAction, replyLinkAction } from "./linkActions";
import { createMessageNavigation } from "./navigation";
import { installPermalinkHandler } from "./permalinkHandler";
import CopyChannelLinkItem from "./views/CopyChannelLinkItem";

const setup: Setup = (ctx) => {
  ctx.provide(
    "message-links",
    createMessageNavigation({
      openLink,
      openInNewPane: service("shell.panes").openInNewPane,
      setActiveView: service("conversations").setActiveView,
    }),
  );
  const share = createIncomingShare();
  share.consumeShareTarget();
  followLaunches();
  ctx.provide("message-links.share", share);
  installPermalinkHandler(ctx.use("message-links.load"));
  ctx.add("messages.action", copyLinkAction, { order: 50 });
  ctx.add("messages.action", replyLinkAction, { order: 30 });
  ctx.add("messages.channelMenu", CopyChannelLinkItem, { order: 50 });
};

export default setup;
