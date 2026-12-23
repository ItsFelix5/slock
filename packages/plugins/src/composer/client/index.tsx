import type { Setup } from "@slock/core";
import { lazyChunk } from "@slock/core/solid";

import { definePluginSettings } from "@slock/plugins/plugins/client/api";
import { createPendingFilesStore } from "./lib/pendingFiles";
import FileInput from "./views/FileInput";
import { DELETE_DRAFT_SHORTCUT } from "./views/popovers/DraftsMenu";
import TargetComposer from "./views/TargetComposer";

const RichTextInput = lazyChunk(() => import("./views/RichTextInput"));

const setup: Setup = (ctx) => {
  const setting = definePluginSettings(ctx, {
    cleanPastedLinks: { default: true, label: "Remove tracking from pasted links" },
  });
  ctx.provide("composer", {
    cleanPastedLinks: setting("cleanPastedLinks"),
    pendingFiles: createPendingFilesStore(),
  });
  ctx.onCleanup(ctx.get("ui").shortcuts.declare([DELETE_DRAFT_SHORTCUT]));
  ctx.add("composer.input", TargetComposer);
  ctx.add("blockkit.fileInput", FileInput);
  ctx.add("blockkit.richTextInput", RichTextInput);
};

export default setup;
