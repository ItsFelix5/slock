import type { Message, Ts } from "@slock/types";

export const includesTs = (message: Message, ts: Ts) =>
  message.ts === ts || !!message.grouped?.some((member) => member.ts === ts);
