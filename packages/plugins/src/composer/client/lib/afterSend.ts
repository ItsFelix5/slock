import type { SentMessage } from "../api";

export function runAfterSend(
  hooks: readonly ((sent: SentMessage) => void | Promise<void>)[],
  sent: SentMessage,
) {
  for (const hook of hooks) {
    void (async () => hook(sent))().catch((error) => console.error("composer.afterSend", error));
  }
}
