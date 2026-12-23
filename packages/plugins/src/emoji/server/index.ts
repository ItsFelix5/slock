import type { Setup } from "@slock/core";
import { slackAssetResponse } from "@slock/plugins/slack/server/api/assets";
import { route, routes } from "@slock/plugins/slack/server/api/router";
import { createEmojiCache, emojiVersion } from "./cache";

const setup: Setup = (ctx) => {
  const cache = createEmojiCache();
  ctx.provide("emoji.server", cache);
  ctx.add(
    "http",
    routes([
      route("GET", "emoji", async (rc) => {
        const { body, etag } = await cache.listJson(rc.creds);
        const headers = {
          "cache-control": "private, no-cache",
          etag,
          vary: "Cookie",
        };
        if (rc.ifNoneMatch === etag) return new Response(null, { headers, status: 304 });
        return new Response(body, {
          headers: { ...headers, "content-type": "application/json; charset=utf-8" },
        });
      }),
      route("GET", "emoji/:name", async (rc) => {
        const url = await cache.imageUrl(rc.params.name, rc.creds);
        const res = await slackAssetResponse(url, rc.creds, rc.acceptEncoding, rc.range);
        res.headers.append("vary", "Cookie");
        const current = url && rc.searchParams.get("v") === emojiVersion(url);
        res.headers.set(
          "cache-control",
          res.ok && current ? "private, max-age=31536000, immutable" : "private, no-cache",
        );
        return res;
      }),
    ]),
  );
  ctx.add("realtime.trim", {
    trim: (event, creds) => cache.apply(creds, event),
    types: ["emoji_changed"],
  });
};

export default setup;
