import type { Setup } from "@slock/core";
import { lazyChunk, service } from "@slock/core/solid";
import { fetchMessagesByIds } from "@slock/plugins/slack/client/api";
import { isChannelId, isTs } from "@slock/slack";
import { Icon, useShortcut } from "@slock/ui";
import {
  completeReminder,
  fetchSaved,
  saveWithReminder,
  toggleSaved,
  updateReminder,
  updateSaved,
} from "./requests";
import { saveAction } from "./saveAction";
import { createLaterSlice } from "./store";
import SavedBadge from "./views/SavedBadge";

const feedback = service("feedback");
const messageFocus = service("messages.focus");
const active = () => messageFocus.active();
const LaterView = lazyChunk(() => import("./views/LaterView"));

const setup: Setup = (ctx) => {
  ctx.add(
    "sidebar.nav",
    {
      button: () => <Icon name="bookmark" size={16} />,
      feed: true,
      id: "later",
      label: "Saved items",
      view: LaterView,
    },
    { order: 20 },
  );
  const store = createLaterSlice(
    {
      completeReminder,
      fetchMessagesByIds,
      fetchSaved,
      saveWithReminder,
      toggleSaved,
      updateReminder,
      updateSaved,
    },
    (...args) => feedback.flash(...args),
  );
  ctx.provide("later", store);
  ctx.add("realtime.handler", {
    run: store.reloadIfRequested,
    types: ["saved_added", "saved_deleted", "saved_clear", "saved_updated", "saved_due"],
  });
  useShortcut({
    combo: { key: "s" },
    enabled: () => active()?.focusedLiveTs() != null,
    group: "Message actions",
    handler: () => {
      const focus = active();
      const ts = focus?.focusedTs();
      const channelId = focus?.channelId();
      if (ts && channelId && isChannelId(channelId) && isTs(ts))
        void store.toggleSaveForLater(channelId, ts);
    },
    id: "messages.saveForLater",
    label: "Save / unsave for later",
    scope: "messages",
  });
  ctx.add("messages.badge", SavedBadge, { order: 10 });
  ctx.add("messages.action", saveAction, { order: 40 });
};

export default setup;
