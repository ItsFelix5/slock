import { isUserId, parseUserId } from "@slock/slack";
import type { Attachment, Message, TeamId, UserId } from "@slock/types";
import { DEFAULT_AVATAR_COLOR } from "@slock/ui";

const USER_PROFILE_ID_RE = /^[UW]/;
const SLACKBOT_ID = parseUserId("USLACKBOT");

export function resolveBotProfileUserId(
  msg: Pick<Message, "botId" | "botName" | "userId">,
): UserId | undefined {
  if (msg.botId?.startsWith("B") && isUserId(msg.botId)) return msg.botId;
  if (msg.botName === "Slackbot") return SLACKBOT_ID;
  return msg.botName &&
    msg.userId &&
    (USER_PROFILE_ID_RE.test(msg.userId) || msg.userId.startsWith("B"))
    ? msg.userId
    : undefined;
}

export function resolveProfileUserId(
  msg: Pick<Message, "botId" | "botName" | "userId">,
): UserId | undefined {
  if (msg.userId && USER_PROFILE_ID_RE.test(msg.userId)) return msg.userId;
  return resolveBotProfileUserId(msg);
}

export function isRealUserId(id: string | undefined): id is UserId {
  return !!id && isUserId(id) && USER_PROFILE_ID_RE.test(id);
}

export interface MessageAuthorFields {
  botIcon?: string;
  botId?: string;
  botName?: string;
  botTeamId?: TeamId;
  userId: UserId | undefined;
}

export function hasRealMessageAuthor(msg: MessageAuthorFields): boolean {
  return !!msg.userId && msg.userId !== msg.botId;
}

export function isBareLinkUnfurl(a: Attachment) {
  return (
    !!a.fromUrl &&
    !a.isMessageUnfurl &&
    !a.titleLink &&
    !a.text &&
    !a.pretext &&
    !a.imageUrl &&
    !a.videoUrl &&
    !a.footer &&
    !a.authorName &&
    !a.blocks?.length &&
    !a.fields?.length &&
    !a.files?.length &&
    !a.actions?.length
  );
}

export function resolveAttachmentAuthorName(
  attachment: Pick<Attachment, "authorId" | "authorName">,
  userById: (id: UserId) => { name: string } | undefined,
): string | undefined {
  return (
    (attachment.authorId ? userById(attachment.authorId)?.name : undefined) ?? attachment.authorName
  );
}

export function resolveAttachmentAuthor(
  attachment: Pick<Attachment, "authorIcon" | "authorId" | "authorName">,
  userById: (id: UserId) => { avatarUrl?: string; name: string } | undefined,
): MessageAuthorAvatarView {
  const { authorIcon, authorId } = attachment;
  return {
    avatarColor: DEFAULT_AVATAR_COLOR,
    avatarUrl: authorIcon ?? (authorId && userById(authorId)?.avatarUrl),
    id: authorId ?? "",
    name: resolveAttachmentAuthorName(attachment, userById) ?? "Forwarded message",
  };
}

export function resolveAuthorDisplayName(
  msg: MessageAuthorFields,
  userName: string | undefined,
  fallback: string,
): string {
  return (
    (hasRealMessageAuthor(msg) ? (userName ?? msg.botName) : (msg.botName ?? userName)) ?? fallback
  );
}

export function unresolvedAuthorFallback(msg: Pick<MessageAuthorFields, "userId">): string {
  return msg.userId ? "Loading…" : "Someone";
}

export function resolveAuthorAvatarUrl(
  msg: MessageAuthorFields,
  userAvatarUrl: string | undefined,
): string | undefined {
  return hasRealMessageAuthor(msg)
    ? (userAvatarUrl ?? msg.botIcon)
    : (msg.botIcon ?? userAvatarUrl);
}

export interface MessageAuthorAvatarView {
  avatarColor: string;
  avatarUrl: string | undefined;
  id: string;
  name: string;
}

export function resolveMessageAuthorAvatar(
  msg: MessageAuthorFields,
  userById: (id: UserId) => { avatarColor?: string; avatarUrl?: string; name: string } | undefined,
): MessageAuthorAvatarView {
  const profileUserId = resolveProfileUserId(msg);
  const user = profileUserId ? userById(profileUserId) : undefined;
  return {
    avatarColor: user?.avatarColor ?? DEFAULT_AVATAR_COLOR,
    avatarUrl: resolveAuthorAvatarUrl(msg, user?.avatarUrl),
    id: profileUserId ?? msg.userId ?? "",
    name: resolveAuthorDisplayName(msg, user?.name, "Unknown"),
  };
}
