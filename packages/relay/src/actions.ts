import { callBot } from "./slack";
import { completeUploads, type FileRequest, reserveUploads } from "./uploads";

type Content = { text: string; blocks?: unknown };

type Post = { action: "post"; threadTs?: string; unfurl?: string[]; uploadId?: string } & Content;

type Edit = { action: "edit"; ts: string } & (
  | { replyBroadcast: true }
  | ({ replyBroadcast?: false; fileIds?: string[] } & Content)
);

export type Reserve = { action: "reserve"; uploadId: string; files: FileRequest[] };

export type Action = Post | Edit | { action: "delete"; ts: string };

type SlackUser = {
  id: string;
  name?: string;
  real_name?: string;
  profile?: { display_name?: string; real_name?: string; image_192?: string };
};

type SentMessage = {
  ts: string;
  metadata?: { event_payload?: { user?: string } };
  files?: { id: string }[];
};

export const uploadOwner = (team: string, userId: string) => `${team}:${userId}`;

async function isChannelManager(team: string, channel: string, userId: string) {
  const assignments = await callBot<{ role_assignments?: { users?: string[] }[] }>(
    team,
    "admin.roles.entity.listAssignments",
    { entity_id: channel },
  );
  return assignments.ok && !!assignments.role_assignments?.some((a) => a.users?.includes(userId));
}

export async function reserve(team: string, channel: string, userId: string, files: FileRequest[]) {
  if (!(await isChannelManager(team, channel, userId))) return "not_a_channel_manager";
  return reserveUploads(team, files);
}

// Slack hides a message's username from the bot once files attach, metadata stays
async function ownedMessage(team: string, channel: string, ts: string, userId: string) {
  const replies = await callBot<{ messages?: SentMessage[] }>(team, "conversations.replies", {
    channel,
    include_all_metadata: "true",
    limit: "1",
    ts,
  });
  const message = replies.ok ? replies.messages?.find((m) => m.ts === ts) : undefined;
  return message?.metadata?.event_payload?.user === userId ? message : undefined;
}

function withContent(params: Record<string, string>, { blocks }: { blocks?: unknown }) {
  if (blocks) params.blocks = JSON.stringify(blocks);
  return params;
}

async function post(team: string, channel: string, userId: string, action: Post) {
  if (!(await isChannelManager(team, channel, userId))) return "not_a_channel_manager";
  const found = await callBot<{ user: SlackUser }>(team, "users.info", { user: userId });
  if (!found.ok) return found.error;
  const { profile, real_name, name } = found.user;
  const params = withContent(
    {
      channel,
      metadata: JSON.stringify({ event_payload: { user: userId }, event_type: "slock_relay" }),
      text: action.text,
      username: profile?.display_name || profile?.real_name || real_name || name || "",
    },
    action,
  );
  if (profile?.image_192) params.icon_url = profile.image_192;
  if (action.threadTs) params.thread_ts = action.threadTs;
  if (action.unfurl && !action.unfurl.length) {
    params.unfurl_links = "false";
    // Slack attaches linked files by unfurling them, which turning both flags off disables
    if (!action.uploadId) params.unfurl_media = "false";
  }
  if (action.uploadId) {
    const files = await completeUploads(team, action.uploadId, uploadOwner(team, userId));
    if (typeof files === "string") return files;
    // chat.update ignores new file_ids on messages with a custom username, hidden links attach them
    params.text += files.map((file) => `<${file.permalink}| >`).join("");
  }
  const posted = await callBot(team, "chat.postMessage", params);
  return posted.ok ? undefined : posted.error;
}

async function edit(team: string, channel: string, message: SentMessage, action: Edit) {
  const target = { channel, ts: action.ts };
  let params: Record<string, string>;
  if (action.replyBroadcast) {
    // Slack rejects content on the call that sends a reply to the channel
    params = { ...target, reply_broadcast: "true" };
  } else {
    params = withContent({ ...target, text: action.text }, action);
    if (action.fileIds) {
      const current = message.files?.map((file) => file.id) ?? [];
      if (action.fileIds.some((id) => !current.includes(id))) return "files_cant_be_added";
      if (action.fileIds.length < current.length) params.file_ids = action.fileIds.join(",");
    }
  }
  const edited = await callBot(team, "chat.update", params);
  return edited.ok ? undefined : edited.error;
}

export async function perform(team: string, channel: string, userId: string, action: Action) {
  if (action.action === "post") return post(team, channel, userId, action);
  const message = await ownedMessage(team, channel, action.ts, userId);
  if (!message) return "cant_update_message";
  if (action.action === "edit") return edit(team, channel, message, action);
  const deleted = await callBot(team, "chat.delete", { channel, ts: action.ts });
  return deleted.ok ? undefined : deleted.error;
}
