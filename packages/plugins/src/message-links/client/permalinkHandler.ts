import { parseUserProfileLink } from "@slock/blockkit";
import { getHost, service } from "@slock/core/solid";
import {
  openConversation,
  openConversationInSplit,
} from "@slock/plugins/conversations/client/api/nav";
import { conversationAccess } from "@slock/plugins/dms/client/api/conversationAccess";
import { fetchPermalinkMessage } from "@slock/plugins/slack/client/api";
import { getActiveAccountId, listAccounts, switchAccount } from "@slock/slack/client";
import type { ChannelId, Ts } from "@slock/types";
import { onLinkClick, opensBeside } from "@slock/ui/linkClick";
import { createEffect, onSettled } from "solid-js";
import { fromWebSlock, takeSharedProtocolLink } from "./api/incomingLinks";
import { openLink } from "./api/openLink";
import {
  createSlackPermalinkOpener,
  navigateToSlackPermalink,
  openSlackPermalinkInSplit,
  parseSlackChannelLink,
  parseSlackPermalink,
} from "./api/slackPermalink";
import { parseSlackUri } from "./api/slackUri";
import { handleMessageCopy } from "./messageCopy";

const bootstrap = service("bootstrap");
const channels = service("channels");
const dms = service("dms");
const feedback = service("feedback");
const users = service("users");

const messageLinks = service("message-links");

export function installPermalinkHandler(
  loaders: () => ((channelId: ChannelId, ts: Ts, threadTs: Ts) => Promise<boolean>)[],
): void {
  const permalinkOpener = createSlackPermalinkOpener({
    navigate: (target, options) => {
      if (options?.split) {
        openSlackPermalinkInSplit(target, messageLinks);
        return;
      }
      navigateToSlackPermalink(target, messageLinks);
    },
    onError: (error) => {
      console.error("Failed to open Slack permalink", error);
      feedback.flash("navigation", "Couldn't open that message. Try again.", "error");
    },
    onUnavailable: () => feedback.flash("navigation", "That message is unavailable.", "error"),
    probe: async (target) => {
      const { channelId, messageTs, threadTs } = target;
      const loads = await Promise.all(
        loaders().map((load) => load(channelId, messageTs, threadTs)),
      );
      if (loads.some(Boolean)) return true;
      const isReply = threadTs !== messageTs;
      return isReply && !!(await fetchPermalinkMessage(channelId, messageTs, threadTs));
    },
  });

  // A link into another signed-in workspace reloads as that account and carries on from there.
  const switchTeam = (teamId: string | undefined, uri: string) => {
    const signedIn = listAccounts().filter((account) => account.teamId === teamId);
    // Already in that workspace, perhaps as one of two accounts in it.
    if (signedIn.some((account) => account.id === getActiveAccountId())) return false;
    const [other] = signedIn;
    if (!other) return false;
    switchAccount(other.id);
    location.assign(`/?url=${encodeURIComponent(uri)}`);
    return true;
  };

  // A link from outside can name a channel nothing has looked up yet.
  const openChannel = async (channelId: ChannelId, beside: boolean) => {
    if (!conversationAccess(channelId).known) await channels.resolveChannel(channelId);
    if (!conversationAccess(channelId).openable) {
      feedback.flash("navigation", "That channel is unavailable.", "error");
      return;
    }
    feedback.clear("navigation");
    if (beside) openConversationInSplit(channelId);
    else openConversation(channelId);
  };

  const openSlackUri = (uri: string, event: MouseEvent) => {
    const target = parseSlackUri(uri);
    if (!target) return false;
    if (switchTeam(target.teamId, uri)) return true;
    if (target.kind === "link") openLink(target.href);
    else if (target.kind === "user")
      void dms.openDmWithUser(target.userId, { split: opensBeside(event) });
    else if (target.kind === "unsupported")
      feedback.flash("navigation", "Slock can't open that Slack link.", "error");
    return true;
  };

  const openSlackLink = (anchor: HTMLAnchorElement, event: MouseEvent) => {
    permalinkOpener.invalidate();
    if (anchor.protocol === "slack:") return openSlackUri(anchor.href, event);

    if (anchor.protocol === "web+slock:") {
      const href = fromWebSlock(anchor.href);
      if (href) openLink(href);
      return true;
    }

    const channelId = parseSlackChannelLink(anchor.href);
    if (channelId) {
      void openChannel(channelId, opensBeside(event));
      return true;
    }

    const userId = parseUserProfileLink(anchor.href);
    if (userId) {
      users.openUserProfile(userId);
      return true;
    }

    const target = parseSlackPermalink(anchor.href);
    if (!target) return false;

    feedback.clear("navigation");
    void permalinkOpener.open(target, { split: opensBeside(event) });
    return true;
  };

  // The link the app was started with waits for the data that says what it points at.
  let shared = takeSharedProtocolLink();
  createEffect(
    () => !!bootstrap.bootstrap().data,
    (loaded) => {
      const link = shared;
      if (!(loaded && link)) return;
      shared = undefined;
      void getHost()
        .idle()
        .then(() => openLink(link));
    },
  );

  onSettled(() => {
    const stopLinkClicks = onLinkClick(openSlackLink);
    document.addEventListener("copy", handleMessageCopy);
    return () => {
      permalinkOpener.invalidate();
      stopLinkClicks();
      document.removeEventListener("copy", handleMessageCopy);
    };
  });
}
