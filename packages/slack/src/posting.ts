import type { ChannelPosting, PostingRule, User } from "@slock/types";

export type PostingLimit = "all" | "topLevel";

function canPost(rule: PostingRule | undefined, me: User): boolean {
  if (!rule) return true;
  if (!rule.type && rule.userIds.length === 0) return false;
  if (rule.userIds.includes(me.id)) return true;
  switch (rule.type) {
    case "admin":
      return !!me.isWorkspaceAdmin;
    case "org_admin":
      return false;
    default:
      return true;
  }
}

export function postingLimit(
  posting: ChannelPosting | undefined,
  me: User | undefined,
): PostingLimit | undefined {
  if (!(posting && me)) return;
  if (posting.readOnly !== undefined || posting.threadOnly !== undefined) {
    if (posting.readOnly) return "all";
    return posting.threadOnly ? "topLevel" : undefined;
  }
  if (canPost(posting.post, me)) return;
  return canPost(posting.thread, me) ? "topLevel" : "all";
}
