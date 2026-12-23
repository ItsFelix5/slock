import type { Setup } from "@slock/core";
import { lazyChunk } from "@slock/core/solid";
import { createActionConfig } from "./config";

const view = lazyChunk(() => import("./views/MessageActionsSettings"));

const setup: Setup = (ctx) => {
  const config = createActionConfig();
  ctx.provide("message-actions", config);
  ctx.add("messages.layout", config.layout, { id: "messages.layout" });
  ctx.add("plugins.settings", { plugin: ctx.id, view });
};

export default setup;
