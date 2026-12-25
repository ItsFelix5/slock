import { afterEach, expect, test } from "bun:test";
import { createHost, type PluginDef } from "@slock/core";
import { setHost, solidReactive } from "@slock/core/solid";
import { parseChannelId, parseFileId } from "@slock/slack";
import setup from "../../../../packages/plugins/src/channel-canvas/client/index";

const id = parseChannelId("C123");
const canvasFileId = parseFileId("F123");

const fakes: PluginDef = {
  id: "fakes",
  setup: (ctx) => {
    ctx.provide("channels", { channelById: () => ({ canvasFileId, id }) } as never);
    ctx.provide("canvas", { canvasTitle: () => "Plan" } as never);
  },
};

async function resolveAt(path: string) {
  history.replaceState(null, "", path);
  const host = createHost({ reactive: solidReactive });
  setHost(host);
  await host.register(fakes, { id: "channel-canvas", requires: ["fakes"], setup });
  return host.items("shell.resolve").map((resolve) => resolve({ id, kind: "channel" }));
}

afterEach(() => history.replaceState(null, "", "/"));

test("a canvas's hosted channel opens as the canvas", async () => {
  expect(await resolveAt("/C123")).toEqual([
    { fileId: canvasFileId, kind: "canvas", title: "Plan" },
  ]);
});

test("?no-canvas-redirect keeps the hosted channel open", async () => {
  expect(await resolveAt("/C123?no-canvas-redirect")).toEqual([undefined]);
});
