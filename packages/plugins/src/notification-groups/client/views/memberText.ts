import { service } from "@slock/core/solid";
import { channelDisplayName } from "@slock/plugins/channels/client/api";
import { isChannelId, isUserId } from "@slock/slack";
import type { Member } from "../../protocol/groups";

const channels = service("channels");
const users = service("users");

export function userLabel(id: string): string {
  return isUserId(id) ? (users.userById(id)?.name ?? id) : id;
}

export function memberLabel(member: Member): string {
  switch (member.type) {
    case "user":
      return userLabel(member.id);
    case "channel":
      return isChannelId(member.id)
        ? channelDisplayName(channels.channelById(member.id), member.id)
        : member.id;
    case "section":
      return channels.sections()?.find((section) => section.id === member.id)?.name ?? "Section";
    default:
      return `"${member.word}"`;
  }
}
