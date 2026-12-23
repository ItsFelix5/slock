import { type BlockKitResolver, noopBlockKitResolver } from "@slock/blockkit";
import { service } from "@slock/core/solid";
import { openConversation } from "@slock/plugins/conversations/client/api/nav";
import { conversationAccess } from "@slock/plugins/dms/client/api/conversationAccess";
import type { ChannelId, UserId } from "@slock/types";
import type { Accessor } from "solid-js";

const usersStore = service("users");
const titles = service("titles");

const dataResolver = {
  onChannelClick: openConversation,
  onUserClick: (id: UserId) => usersStore.openUserProfile(id),
  resolveChannel: (id: ChannelId) => {
    const access = conversationAccess(id);
    return access.known ? { ...access, label: titles.label(id), name: titles.title(id) } : access;
  },
  resolveUser: (id: UserId) => {
    const user = usersStore.userById(id);
    return user ? { isSelf: id === usersStore.currentUserId(), name: user.name } : undefined;
  },
};

export function createBlockKitResolver(contributions: Accessor<Partial<BlockKitResolver>[]>) {
  const merged = () => ({
    ...noopBlockKitResolver,
    ...dataResolver,
    ...Object.assign({}, ...contributions()),
  });
  return new Proxy(noopBlockKitResolver, {
    get: (_, key) => Reflect.get(merged(), key),
  });
}
