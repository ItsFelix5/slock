import { service } from "@slock/core/solid";
import { defineMutation } from "@slock/plugins/query/client/api";
import type { Overlay } from "@slock/resource";
import { replyError } from "@slock/slack";
import { apiDelete, apiPut } from "@slock/slack/client";
import type { UserId, UserPrefs } from "@slock/types";

const feedback = service("feedback");

async function setVip(userId: UserId, on: boolean): Promise<void> {
  const url = `/api/users/${userId}/vip`;
  const data = await (on ? apiPut(url, {}) : apiDelete(url));
  if (!data.ok) throw replyError(data, "users.priority failed");
}

async function setVipOverridesDnd(enabled: boolean): Promise<void> {
  const data = await apiPut("/api/vips/dnd-override", { enabled });
  if (!data.ok) throw replyError(data, "users.prefs.set failed");
}

export function createVipActions(deps: {
  overlayUserPrefs: (change: (current: UserPrefs) => UserPrefs) => Overlay;
}) {
  const listing = defineMutation<{ on: boolean; userId: UserId }>({
    key: ({ userId }) => userId,
    mode: "single",
    onError: (error) => {
      console.error("Failed to change VIP", error);
      feedback.error("vips", "Failed to update VIPs.");
    },
    optimistic: ({ on, userId }, transaction) =>
      transaction.hold(
        deps.overlayUserPrefs((prefs) => ({
          ...prefs,
          vipUserIds: [...prefs.vipUserIds.filter((id) => id !== userId), ...(on ? [userId] : [])],
        })),
      ),
    run: ({ on, userId }) => setVip(userId, on),
  });

  const overriding = defineMutation<boolean>({
    mode: "single",
    onError: (error) => {
      console.error("Failed to change VIP override", error);
      feedback.error("vips", "Failed to update VIP settings.");
    },
    optimistic: (enabled, transaction) =>
      transaction.hold(deps.overlayUserPrefs((prefs) => ({ ...prefs, vipOverridesDnd: enabled }))),
    run: setVipOverridesDnd,
  });

  return {
    isVipPending: (userId: UserId) => listing.pending(userId),
    setVip: (userId: UserId, on: boolean) => listing.run({ on, userId }),
    setVipOverridesDnd: (enabled: boolean) => overriding.run(enabled),
  };
}
