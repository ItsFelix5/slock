import { service } from "@slock/core/services";
import type { ChannelId, Ts } from "@slock/types";
import { jsonHeaders } from "./auth.ts";
import { errorResponse, okResponse, slackErrorResponse } from "./jsonResponse.ts";
import type { RouteCtx } from "./router.ts";
import { callSlack } from "./slackClient.ts";

const env = service("env");

const RELAY_COMMAND = "/slock-relay";
const TRAILING_SLASH = /\/$/;

type RelayAction =
  | {
      action: "post";
      text?: string;
      threadTs?: Ts;
      blocks?: unknown;
      unfurl?: string[];
      uploadId?: string;
    }
  | {
      action: "edit";
      ts: Ts;
      text?: string;
      blocks?: unknown;
      fileIds?: string[];
      replyBroadcast?: boolean;
    }
  | { action: "delete"; ts: Ts }
  | { action: "reserve"; uploadId: string; files: unknown };

async function sendRelayAction(ctx: RouteCtx, channel: ChannelId, action: RelayAction) {
  const { creds } = ctx;
  if (!creds) return errorResponse("not_configured", 401);
  const sent = await callSlack(
    "chat.command",
    { channel, command: RELAY_COMMAND, text: JSON.stringify(action) },
    creds,
  );
  return sent.ok ? okResponse() : slackErrorResponse(sent, "relay");
}

export function relayBroadcast(ctx: RouteCtx, channel: ChannelId, body: object) {
  return sendRelayAction(ctx, channel, { ...body, action: "post" });
}

export async function relayReserve(ctx: RouteCtx, channel: ChannelId, files: unknown) {
  const relayUrl = Bun.env.SLOCK_RELAY_URL?.replace(TRAILING_SLASH, "");
  if (!relayUrl) return errorResponse("relay_files_unavailable", 501);
  const uploadId = crypto.randomUUID();
  const sent = await sendRelayAction(ctx, channel, { action: "reserve", files, uploadId });
  if (!sent.ok) return sent;
  const res = await env.fetch(`${relayUrl}/uploads/${uploadId}`, {
    signal: AbortSignal.timeout(20_000),
  });
  return new Response(await res.text(), { headers: jsonHeaders, status: res.status });
}

export function relayEdit(ctx: RouteCtx, channel: ChannelId, ts: Ts, body: object) {
  return sendRelayAction(ctx, channel, { ...body, action: "edit", ts });
}

export function relayDelete(ctx: RouteCtx, channel: ChannelId, ts: Ts) {
  return sendRelayAction(ctx, channel, { action: "delete", ts });
}
