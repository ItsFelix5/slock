import type { Setup } from "@slock/core";
import { logUnknown } from "@slock/core";
import { jsonResponse, slackErrorResponse } from "@slock/plugins/slack/server/api/jsonResponse";
import type { Route } from "@slock/plugins/slack/server/api/router";
import { mutate, route, routes } from "@slock/plugins/slack/server/api/router";
import {
  completeSaved,
  fetchSavedTexts,
  savedKey,
} from "@slock/plugins/slack/server/api/savedItems";
import { callSlack } from "@slock/plugins/slack/server/api/slackClient";
import type { SavedListReply } from "@slock/plugins/slack/server/api/slackReplies";

const list: Route[] = [
  route("POST", "messages/:channel/:ts/save", (ctx) =>
    mutate(
      "saved.add",
      { item_id: ctx.params.channel, item_type: "message", ts: ctx.params.ts },
      ctx,
    ),
  ),

  route("DELETE", "messages/:channel/:ts/save", (ctx) =>
    mutate(
      "saved.delete",
      { item_id: ctx.params.channel, item_type: "message", ts: ctx.params.ts },
      ctx,
    ),
  ),

  route("POST", "messages/:channel/:ts/reminder", async (ctx) => {
    const { dateDue } = await ctx.body.json<{ dateDue: number }>();
    return mutate(
      "saved.add",
      {
        date_due: String(dateDue),
        item_id: ctx.params.channel,
        item_type: "message",
        ts: ctx.params.ts,
      },
      ctx,
    );
  }),

  route("PATCH", "messages/:channel/:ts/save", async (ctx) => {
    const { dateDue } = await ctx.body.json<{ dateDue: number }>();
    return mutate(
      "saved.update",
      {
        item_id: ctx.params.channel,
        item_type: "message",
        ts: ctx.params.ts,
        date_due: String(dateDue),
      },
      ctx,
    );
  }),

  route("PATCH", "saved/reminders/:id", async (ctx) => {
    const { dateDue } = await ctx.body.json<{ dateDue: number }>();
    return mutate(
      "saved.update",
      { date_due: String(dateDue), item_id: ctx.params.id, item_type: "reminder" },
      ctx,
    );
  }),

  route("POST", "saved/reminders/:id/complete", async (ctx) => {
    const data = await completeSaved({ id: ctx.params.id, type: "reminder" }, ctx.creds);
    return data.ok ? jsonResponse({ ok: true }) : slackErrorResponse(data, "saved.update");
  }),

  route("GET", "saved", async (ctx) => {
    const data = await callSlack<SavedListReply>("saved.list", { limit: "40" }, ctx.creds);
    if (!data.ok) return slackErrorResponse(data, "saved.list");

    const open = (data.saved_items ?? data.items ?? []).filter(
      (item) => !item.state || item.state === "in_progress",
    );
    const texts = await fetchSavedTexts(
      open.filter((item) => item.item_type === "reminder"),
      ctx.creds,
    );
    const normalized = open.flatMap((item): SavedEntry[] => {
      const dateDue = item.date_due || undefined;
      if (item.item_type === "reminder") {
        const id = item.item_id;
        return id ? [{ dateDue, id, text: texts.get(savedKey(id, item.ts)) ?? "" }] : [];
      }
      if (item.item_type && item.item_type !== "message") {
        logUnknown("saved item", item.item_type);
        return [];
      }
      const channelId = item.item_id ?? item.channel_id ?? item.channel;
      const ts = item.ts ?? item.message_ts;
      return channelId && ts ? [{ channelId, dateCreated: item.date_created, dateDue, ts }] : [];
    });
    return jsonResponse({ items: normalized, ok: true });
  }),
];

type SavedEntry =
  | { dateDue?: number; id: string; text: string }
  | { channelId: string; dateCreated?: number; dateDue?: number; ts: string };

const setup: Setup = (ctx) => {
  ctx.add("http", routes(list));
};

export default setup;
