import { formatTime, type Setup } from "@slock/core";
import { lazyChunk, service } from "@slock/core/solid";
import { definePluginSettings } from "@slock/plugins/plugins/client/api";
import { gatewayHandler } from "@slock/plugins/realtime/client/api";
import type { PaneContent } from "@slock/plugins/shell/client/api/types";
import { narrowPaneContent, type Pane, useShortcut } from "@slock/ui";
import { Show } from "solid-js";
import type { HuddlePaneContent } from "./api";
import { createHuddles } from "./huddles";
import AuthorHuddle from "./views/AuthorHuddle";
import Dock from "./views/Dock";
import HuddleButton from "./views/HuddleButton";
import HuddleCard from "./views/HuddleCard";
import Ring from "./views/Ring";
import RowHuddle from "./views/RowHuddle";
import UserHuddle from "./views/UserHuddle";

const HuddlePane = lazyChunk(() => import("./views/HuddlePane"));

function HuddleView(props: { pane: Pane<PaneContent | null> }) {
  return (
    <Show keyed when={narrowPaneContent<PaneContent, HuddlePaneContent>(props.pane, "huddle")}>
      {(pane) => <HuddlePane pane={pane} />}
    </Show>
  );
}

const setup: Setup = (ctx) => {
  const conversations = service("conversations");
  const titles = service("titles");
  const setting = definePluginSettings(ctx, {
    joinMuted: { default: true, label: "Join channel huddles muted" },
    ring: { default: true, label: "Ring when someone invites me" },
    sounds: { default: true, label: "Join and leave sounds" },
  });
  const huddles = createHuddles({
    joinMuted: setting("joinMuted"),
    ring: setting("ring"),
    sounds: setting("sounds"),
  });
  ctx.provide("huddles", huddles);
  ctx.onCleanup(huddles.dispose);
  window.addEventListener("pagehide", huddles.dispose);
  ctx.onCleanup(() => window.removeEventListener("pagehide", huddles.dispose));

  ctx.add(
    "realtime.handler",
    gatewayHandler(
      ["huddle_invite", "huddle_invite_cancel", "sh_room_join", "sh_room_leave", "sh_room_update"],
      huddles.onGatewayEvent,
    ),
  );
  ctx.add("realtime.reconnect", () => void huddles.refresh());
  ctx.add(
    "shell.pane",
    {
      kind: "huddle",
      size: 0.5,
      tabLabel: (content) =>
        content.kind === "huddle" ? `Huddle in ${titles.label(content.channelId)}` : "…",
      view: HuddleView,
    },
    { order: 25 },
  );
  ctx.add("messages.header", HuddleButton, { order: 3 });
  ctx.add("messages.badge", AuthorHuddle, { order: 5 });
  ctx.add("messages.system", (msg, channelId) =>
    msg.huddle ? (
      <HuddleCard channelId={channelId} huddle={msg.huddle} time={formatTime(msg.ts)} />
    ) : undefined,
  );
  ctx.add("home.rowEnd", RowHuddle);
  ctx.add("profile.meta", UserHuddle, { order: 10 });
  ctx.add("sidebar.footer", Dock);
  ctx.add("shell.overlay", Ring);

  useShortcut({
    allowInInputs: true,
    allowRepeat: false,
    combo: { key: " ", mod: true, shift: true },
    enabled: () => !!huddles.call.active(),
    group: "App",
    handler: () => huddles.call.setMuted(!huddles.call.muted()),
    id: "huddles.mute",
    label: "Mute / unmute in huddle",
    scope: "general",
  });
  useShortcut({
    allowInInputs: true,
    allowRepeat: false,
    combo: { alt: true, key: "h", mod: true, shift: true },
    group: "App",
    handler: () => {
      const view = conversations.activeView();
      if (huddles.call.active()) huddles.leave();
      else if (view) huddles.openPane(view.id);
    },
    id: "huddles.toggle",
    label: "Open / leave huddle",
    scope: "general",
  });
};

export default setup;
