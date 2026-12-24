import { service } from "@slock/core/solid";
import type { BindEditor } from "@slock/plugins/composer/client/api";

const SEND_INTERVAL_MS = 3000;

const env = service("env");

export function sendTyping(
  send: (payload: unknown) => boolean,
  enabled: () => boolean,
): BindEditor {
  return (editor, host) => {
    const { props } = host;
    if (!props || props.editing) return;
    let lastSent = 0;
    return editor.onChange((source) => {
      if (!enabled()) return;
      const now = env.now();
      if (source !== "user" || now - lastSent < SEND_INTERVAL_MS || !editor.getText().trim())
        return;
      lastSent = now;
      send({ channel: props.channelId, thread_ts: props.threadTs, type: "typing" });
    });
  };
}
