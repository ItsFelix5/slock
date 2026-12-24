import type { Setup } from "@slock/core";
import { service } from "@slock/core/solid";
import { definePluginSettings } from "@slock/plugins/plugins/client/api";
import { Icon, useEscapeClose, useShortcut } from "@slock/ui";
import { createSignal } from "solid-js";
import { UNREAD_MARKS } from "./api";
import ChannelSectionList from "./views/ChannelSectionList";
import HomeView from "./views/HomeView";

const setup: Setup = (ctx) => {
  const sidebar = service("sidebar");
  const setting = definePluginSettings(ctx, {
    hideMuted: { default: false, label: "Hide muted channels" },
  });
  const hideMuted = setting("hideMuted");
  const [unreadsOnly, setUnreadsOnly] = createSignal(false);
  const [rowsHeld, holdRows] = createSignal(false);
  useEscapeClose(() => setUnreadsOnly(false), unreadsOnly);
  useShortcut({
    combo: { key: "u", shift: true },
    enabled: () => !unreadsOnly(),
    group: "Channels and search",
    handler: () => {
      sidebar.setNavView("home");
      setUnreadsOnly(true);
    },
    id: "sidebar.unreadsOnly",
    label: "Show unread channels only",
    scope: "general",
  });
  ctx.add("focus.distraction", { id: UNREAD_MARKS, label: "Unread marks in the sidebar" });
  ctx.add(
    "home.section",
    (props) => <ChannelSectionList {...props} hideMuted={hideMuted()} rowsHeld={rowsHeld} />,
    { order: 10 },
  );
  ctx.add(
    "sidebar.nav",
    {
      button: () => <Icon name={unreadsOnly() ? "mark-as-unread" : "home"} size={16} />,
      id: "home",
      label: "Home",
      select: (active) => {
        if (active) setUnreadsOnly(!unreadsOnly());
        else sidebar.setNavView("home");
      },
      view: () => <HomeView holdRows={holdRows} unreadsOnly={unreadsOnly} />,
    },
    { order: 0 },
  );
};

export default setup;
