import type { Ts } from "@slock/types";
import { Icon } from "@slock/ui";
import type { JSX } from "@solidjs/web";
import { Show } from "solid-js";
import MessageTime from "./MessageTime";

export default function DeletedMessage(props: {
  author: string;
  count: number;
  ts: Ts;
  expanded: boolean;
  isThread: boolean;
  onToggle?: () => void;
  originals: JSX.Element;
  children: JSX.Element;
}) {
  const noun = () => (props.isThread ? "thread" : "message");
  return (
    <div class="message-deleted-stack">
      <div class="message-deleted-header">
        <div class="message-system-icon flex-center">
          <Icon name="trash" size={16} />
        </div>
        <div class="message-body">
          <div class="message-system-body">
            <Show fallback={<span>This {noun()} was deleted</span>} when={props.onToggle}>
              {(toggle) => (
                <button
                  aria-expanded={props.expanded ? "true" : "false"}
                  class="btn-reset message-deleted-toggle flex-align-center"
                  onClick={(e) => {
                    e.currentTarget.closest<HTMLElement>(".message-row")?.focus();
                    toggle()();
                  }}
                  type="button"
                >
                  {props.count > 1
                    ? `${props.count} messages were deleted`
                    : `${props.author}'s ${noun()} was deleted`}
                  <Icon name={props.expanded ? "caret-down" : "caret-right"} size={12} />
                </button>
              )}
            </Show>
            <MessageTime ts={props.ts} />
          </div>
          {props.children}
        </div>
      </div>
      {props.originals}
    </div>
  );
}
