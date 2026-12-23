import { service } from "@slock/core/solid";
import { formatInteractorNames } from "@slock/plugins/users/client/api";
import type { UserId } from "@slock/types";
import { DEFAULT_AVATAR_COLOR } from "@slock/ui";

const usersStore = service("users");

export function reactorNames(ids: UserId[]) {
  return formatInteractorNames(ids, usersStore.currentUserId(), usersStore.userById);
}

export function reactorUser(id: UserId) {
  return usersStore.userById(id) ?? { avatarColor: DEFAULT_AVATAR_COLOR, id, name: "" };
}
