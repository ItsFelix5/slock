import type { Message } from "@slock/types";
import { createStore } from "solid-js";
import { ensureMessageList } from "./storeWrites";

const MAX_CACHED_REACTION_MESSAGES = 200;

export function createReactionMessageCache() {
  const [reactionMessages, setReactionMessages] = createStore<Record<string, Message[]>>({});
  const editReactionList = (key: string, edit: (list: Message[]) => void) =>
    setReactionMessages((s) => edit(ensureMessageList(s, key)));
  const cacheReactionMessages = (resolved: Map<string, Message>) =>
    setReactionMessages((cached) => {
      for (const [key, message] of resolved) cached[key] = [message];
      const keys = Object.keys(cached);
      for (const key of keys.slice(0, Math.max(0, keys.length - MAX_CACHED_REACTION_MESSAGES)))
        delete cached[key];
    });
  return { cacheReactionMessages, editReactionList, reactionMessages };
}
