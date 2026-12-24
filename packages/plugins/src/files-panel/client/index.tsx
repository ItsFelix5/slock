import type { Setup } from "@slock/core";
import { lazyChunk } from "@slock/core/solid";

import { createFilesLinksPanel } from "./store";
import FilesLinksButton from "./views/FilesLinksButton";

const FilesLinksTakeover = lazyChunk(() => import("./views/FilesLinksTakeover"));

const setup: Setup = (ctx) => {
  const panel = createFilesLinksPanel();
  ctx.provide("files-panel", panel);
  ctx.onCleanup(panel.closeFilesLinksPanel);
  ctx.add("conversations.opened", panel.closeFilesLinksPanel);
  ctx.add("composer.editor", (editor, host) =>
    editor.onChange((source) => {
      if (source === "user" && panel.filesLinksChannelId() === host.props?.channelId)
        panel.closeFilesLinksPanel();
    }),
  );
  ctx.add("messages.header", FilesLinksButton, { order: 100 });
  ctx.add("messages.takeover", {
    active: (view) => panel.filesLinksChannelId() === view.id,
    view: FilesLinksTakeover,
  });
};

export default setup;
