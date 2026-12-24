import type { Ts } from "@slock/types";
import { IconButton, Menu } from "@slock/ui";
import type { MessageBarProps } from "../../api";
import { BarActions, MenuActions } from "../../api/messageActionSlots";

export default function MessageActionsBar(
  props: MessageBarProps & {
    moreMenuTs: () => Ts | null;
    onToggleMoreMenu: (ts: Ts) => void;
  },
) {
  const pickerOpen = () => props.reactionPickerTs() === props.msg.ts;
  const moreOpen = () => props.moreMenuTs() === props.msg.ts;
  const toggleMore = () => props.onToggleMoreMenu(props.msg.ts);

  return (
    <div class={["message-hover-actions", { "force-visible": pickerOpen() || moreOpen() }]}>
      <BarActions {...props} />
      <Menu
        align="end"
        class="message-hover-picker-wrap"
        onClose={toggleMore}
        open={moreOpen()}
        panelClass="menu-panel message-more-menu"
        trigger={
          <IconButton
            class="message-hover-btn icon-shift busy hover-hl"
            icon="ellipsis-vertical-filled"
            aria-label="More actions"
            onClick={toggleMore}
            tabindex={props.rowFocused() ? undefined : -1}
          />
        }
      >
        <MenuActions {...props} close={toggleMore} />
      </Menu>
    </div>
  );
}
