import { Mrkdwn } from "@slock/blockkit";
import { firstTruthy } from "@slock/core";
import { usePoint } from "@slock/core/solid";
import type { ChannelId, Message } from "@slock/types";
import { Icon } from "@slock/ui";
import { createMemo, Show } from "solid-js";
import { systemMessageIcon } from "../../lib/systemMessageIcon";
import MessageTime from "./MessageTime";

export default function SystemMessageContent(props: { channelId: ChannelId; msg: Message }) {
  const views = usePoint("messages.system");
  const custom = createMemo(() => firstTruthy(views(), (view) => view(props.msg, props.channelId)));
  return (
    <Show
      fallback={
        <>
          <div class="message-system-icon flex-center">
            <Icon name={systemMessageIcon(props.msg.subtype)} size={16} />
          </div>
          <div class="message-body message-system-body">
            <span class="message-text">
              <Mrkdwn text={props.msg.text} />
            </span>
            <MessageTime ts={props.msg.ts} />
          </div>
        </>
      }
      when={custom()}
    >
      {custom()}
    </Show>
  );
}
