import { ifPresent, parseChannelId, parseUserId, replyError } from "@slock/slack";
import { apiGet } from "@slock/slack/client";
import type { ChannelId, UserId } from "@slock/types";

export type MembershipKind = "public" | "private" | "mpim" | "im";

export type Membership = {
  id: ChannelId;
  kind: MembershipKind;
  name: string;
  userId?: UserId;
  created: boolean;
};

type RawMembership = Omit<Membership, "id" | "userId"> & { id: string; userId?: string };

export const MEMBERSHIPS_STALE_MS = 30 * 60_000;

export type MembershipList = { memberships: Membership[]; truncated: boolean };

export async function fetchMemberships(
  userId: UserId,
  signal: AbortSignal,
): Promise<MembershipList> {
  const data = await apiGet<{ memberships: RawMembership[]; truncated: boolean }>(
    `/api/users/${userId}/memberships`,
    signal,
  );
  if (!data.ok) throw replyError(data, "memberships lookup failed");
  return {
    memberships: data.memberships.map((m) => ({
      ...m,
      id: parseChannelId(m.id),
      userId: ifPresent(parseUserId, m.userId),
    })),
    truncated: data.truncated,
  };
}
