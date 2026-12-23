import { service } from "@slock/core/solid";
import type { User, UserId } from "@slock/types";

const users = service("users");

export const knownUsers = (ids: UserId[] | undefined): User[] =>
  (ids ?? []).flatMap((id) => users.userById(id) ?? []);

export const userName = (id: UserId) => users.userById(id)?.name ?? "";
