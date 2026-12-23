import { formatDayTime, formatTime } from "@slock/core";
import { service } from "@slock/core/solid";
import type { Ts } from "@slock/types";
import { Tooltip } from "@slock/ui";

const env = service("env");

export default function MessageTime(props: { ts: Ts }) {
  return (
    <Tooltip content={formatDayTime(props.ts, env.now())}>
      <span class="message-time meta-dim">{formatTime(props.ts)}</span>
    </Tooltip>
  );
}
