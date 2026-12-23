import { compareTs } from "@slock/slack";
import type { Message } from "@slock/types";
import { tsToMs } from "../lib/tsTime";

// Slack stamps an ephemeral with its whole second plus a counter (1797369200.000300), so by ts it
// lands above the message that triggered it. It counts as the end of that second instead.
export function orderMs(message: Message): number {
  const ms = tsToMs(message.ts);
  return message.isEphemeral ? (Math.floor(ms / 1000) + 1) * 1000 : ms;
}

export function compareMessages(a: Message, b: Message): number {
  return orderMs(a) - orderMs(b) || compareTs(a.ts, b.ts) || (a.id < b.id ? -1 : 1);
}

const isPosted = (message: Message) => !message.isEphemeral;

export const oldestPosted = (list: readonly Message[] | undefined) => list?.find(isPosted);

export const newestPosted = (list: readonly Message[] | undefined) => list?.findLast(isPosted);
