import type { Setup } from "@slock/core";
import { isRecord } from "@slock/core";
import {
  errorResponse,
  jsonResponse,
  slackErrorResponse,
} from "@slock/plugins/slack/server/api/jsonResponse";
import {
  relayBroadcast,
  relayDelete,
  relayEdit,
  relayReserve,
} from "@slock/plugins/slack/server/api/relayMessages";
import type { Route } from "@slock/plugins/slack/server/api/router";
import { mutate, route, routes } from "@slock/plugins/slack/server/api/router";
import { callSlack } from "@slock/plugins/slack/server/api/slackClient";
import type { HistoryReply } from "@slock/plugins/slack/server/api/slackReplies";
import { trimChannel } from "@slock/plugins/slack/server/api/trim/slackChannels";
import { trimUser } from "@slock/plugins/slack/server/api/trim/slackEntities";
import { trimAttachment, trimMessage } from "@slock/plugins/slack/server/api/trim/slackMessages";
import { isRawMessage } from "@slock/slack";
import type { RawAttachment, RawChannel, RawMessage, RawUser } from "@slock/types";
import { historyParams, trimHistory } from "./api";
import { channelPreloads } from "./preload";

function trimMessagesListEntry(entry: unknown): unknown {
  if (Array.isArray(entry)) return entry.map(trimMessagesListEntry);
  if (!isRecord(entry)) return entry;
  if (isRawMessage(entry)) return trimMessage(entry);
  if (entry.messages !== undefined) return { messages: trimMessagesListEntry(entry.messages) };
  return Object.fromEntries(
    Object.entries(entry).map(([key, value]) => [key, trimMessagesListEntry(value)]),
  );
}

const list: Route[] = [
  route("GET", "channels/:id/messages", async (ctx) => {
    const params = historyParams({ channel: ctx.params.id, limit: "60" }, ctx.searchParams);
    const data = await callSlack<HistoryReply>("conversations.history", params, ctx.creds);
    if (!data.ok) {
      return slackErrorResponse(data, "conversations.history");
    }
    return jsonResponse(trimHistory(data));
  }),

  route("POST", "channels/:id/messages", async (ctx) => {
    const body = await ctx.body.json<{
      text?: string;
      threadTs?: string;
      blocks?: unknown;
      unfurl?: string[];
      draft?: { clientMsgId: string; id: string };
    }>();
    if (!body.text) return errorResponse("invalid_text", 400);
    const params: Record<string, string> = {
      channel: ctx.params.id,
      text: body.text,
    };
    if (body.draft) {
      params.draft_id = body.draft.id;
      params.client_msg_id = body.draft.clientMsgId;
      params.xArgs = JSON.stringify({ draft_id: body.draft.id });
    }
    if (body.threadTs) params.thread_ts = body.threadTs;
    if (body.blocks) params.blocks = JSON.stringify(body.blocks);
    if (body.unfurl) params.unfurl = JSON.stringify(body.unfurl.map((url) => ({ url })));
    const data = await callSlack<PostMessageReply>("chat.postMessage", params, ctx.creds);
    if (!data.ok) {
      return slackErrorResponse(data, "chat.postMessage");
    }
    return jsonResponse({ ok: true, ts: data.ts });
  }),

  route("POST", "channels/:id/messages/broadcast", async (ctx) =>
    relayBroadcast(ctx, ctx.params.id, await ctx.body.json()),
  ),

  route("POST", "channels/:id/messages/broadcast/uploads", async (ctx) => {
    const { files } = await ctx.body.json<{ files?: unknown[] }>();
    if (!files?.length) return errorResponse("invalid_file", 400);
    return relayReserve(ctx, ctx.params.id, files);
  }),

  route("POST", "channels/:id/unfurl", async (ctx) => {
    const { url } = await ctx.body.json<{ url?: string }>();
    if (!url) return errorResponse("invalid_url", 400);
    const data = await callSlack<UnfurlLinkReply>(
      "chat.unfurlLink",
      {
        channel: ctx.params.id,
        url,
      },
      ctx.creds,
    );
    if (!data.ok) return slackErrorResponse(data, "chat.unfurlLink");
    const attachment = data.attachments?.[url];
    return jsonResponse({ attachment: attachment && trimAttachment(attachment), ok: true });
  }),

  route("PATCH", "channels/:id/messages/:ts", async (ctx) => {
    const { id: channelId, ts } = ctx.params;
    const body = await ctx.body.json<{
      text?: string;
      blocks?: unknown;
      fileIds?: string[];
      replyBroadcast?: boolean;
      relayed?: boolean;
    }>();
    const params: Record<string, string> = { channel: channelId, ts };
    if (body.replyBroadcast) {
      params.reply_broadcast = "true";
    } else {
      if (!body.text) return errorResponse("invalid_text", 400);
      params.text = body.text;
      if (body.blocks) params.blocks = JSON.stringify(body.blocks);
    }

    if (body.relayed) {
      const { blocks, fileIds, replyBroadcast, text } = body;
      return relayEdit(ctx, channelId, ts, { blocks, fileIds, replyBroadcast, text });
    }

    const data = await callSlack(
      "chat.update",
      body.fileIds ? { ...params, file_ids: body.fileIds.length ? body.fileIds : "" } : params,
      ctx.creds,
    );
    if (!data.ok) {
      return slackErrorResponse(data, "chat.update");
    }
    return jsonResponse({ ok: true });
  }),

  route("DELETE", "channels/:id/messages/:ts", async (ctx) => {
    const { id: channelId, ts } = ctx.params;
    const { broadcastOnly, relayed } = await ctx.body
      .json<{ broadcastOnly?: boolean; relayed?: boolean }>()
      .catch((): { broadcastOnly?: boolean; relayed?: boolean } => ({}));

    if (relayed) return relayDelete(ctx, channelId, ts);

    const params: Record<string, string> = { channel: channelId, ts };
    if (broadcastOnly) params.broadcast_delete = "true";
    return mutate("chat.delete", params, ctx);
  }),

  route("DELETE", "channels/:id/messages/:ts/attachments/:attachment", (ctx) => {
    const { id: channel, ts, attachment } = ctx.params;
    return mutate("chat.deleteAttachment", { attachment, channel, ts }, ctx);
  }),

  route("POST", "messages/lookup", async (ctx) => {
    const { messageIds } = await ctx.body.json<{
      messageIds?: { channel: string; timestamps: string[] }[];
    }>();
    if (!messageIds?.length) return errorResponse("invalid_message_ids", 400);
    const data = await callSlack<MessagesListReply>(
      "messages.list",
      { message_ids: JSON.stringify(messageIds) },
      ctx.creds,
    );
    if (!data.ok) {
      return slackErrorResponse(data, "messages.list");
    }
    return jsonResponse({ messages: trimMessagesListEntry(data.messages), ok: true });
  }),

  route("GET", "channels/:id/view", async (ctx) => {
    const data = await callSlack<ConversationViewReply>(
      "conversations.view",
      {
        canonical_avatars: "true",
        channel: ctx.params.id,
        count: "30",
        ignore_replies: "true",
        include_full_users: "true",
        include_mutation_timestamps: "true",
        include_stories: "true",
        include_use_case: "true",
        no_members: "true",
        no_self: "true",
        no_user_profile: "true",
      },
      ctx.creds,
    );
    if (!data.ok) return slackErrorResponse(data, "conversations.view");
    return jsonResponse({
      channel: data.channel && trimChannel(data.channel),
      ok: true,
      users: data.users?.map(trimUser),
    });
  }),
];

const setup: Setup = (ctx) => {
  ctx.add("web.preload", channelPreloads);
  ctx.add("http", routes(list));
};

export default setup;

type PostMessageReply = { ts?: string };

type UnfurlLinkReply = { attachments?: Record<string, RawAttachment> };

type MessagesListReply = { messages?: unknown };

type ConversationViewReply = {
  channel?: RawChannel;
  history?: { has_more?: boolean; messages?: RawMessage[] };
  users?: RawUser[];
};
