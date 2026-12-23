import { IconButton, type IconName, MenuItem } from "@slock/ui";
import { Show } from "solid-js";
import type { MessageAction, MessageActionProps, MessageMenuProps, MessageSurface } from "../api";

type ActionState = { label?: string; icon?: IconName; active?: boolean; disabled?: boolean };

type SimpleActionSpec = {
  id: string;
  label: string;
  icon: IconName;
  show: MessageSurface[];
  danger?: boolean;
  deleted?: boolean;
  available?: (props: MessageActionProps) => boolean;
  state?: (props: MessageActionProps) => ActionState;
  run: (props: MessageActionProps, event: MouseEvent) => void;
};

export function simpleAction(spec: SimpleActionSpec): MessageAction {
  const visible = (props: MessageActionProps) =>
    (spec.deleted || !props.msg.deleted) && (spec.available?.(props) ?? true);
  const state = (props: MessageActionProps) => spec.state?.(props) ?? {};
  const item = (props: MessageMenuProps) => (
    <Show when={visible(props)}>
      <MenuItem
        danger={spec.danger}
        disabled={state(props).disabled}
        icon={state(props).icon ?? spec.icon}
        onClick={(event) => {
          props.close();
          spec.run(props, event);
        }}
      >
        {state(props).label ?? spec.label}
      </MenuItem>
    </Show>
  );
  return {
    bar: (props) => (
      <Show when={visible(props)}>
        <IconButton
          active={state(props).active}
          class="message-hover-btn icon-shift busy hover-hl"
          disabled={state(props).disabled}
          icon={state(props).icon ?? spec.icon}
          aria-label={state(props).label ?? spec.label}
          onClick={(event) => spec.run(props, event)}
          tabindex={props.rowFocused() ? undefined : -1}
        />
      </Show>
    ),
    icon: spec.icon,
    id: spec.id,
    label: spec.label,
    menu: item,
    show: spec.show,
    tile: item,
  };
}
