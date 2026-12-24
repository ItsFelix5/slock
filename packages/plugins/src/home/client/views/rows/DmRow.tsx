import { Slot, service } from "@slock/core/solid";
import { conversationDragSource } from "@slock/plugins/conversations/client/api/conversationDrag";
import { openConversationInSplit } from "@slock/plugins/conversations/client/api/nav";
import { SplitNavigation } from "@slock/plugins/shell/client/api/SplitNavigation";
import type { ChannelId } from "@slock/types";
import {
  Avatar,
  AvatarStack,
  ContextMenu,
  IconButton,
  InlineFeedback,
  useContextMenu,
} from "@slock/ui";
import { createMemo, Show } from "solid-js";
import { UNREAD_MARKS } from "../../api";
import SidebarRowEnd from "./SidebarRowEnd";
import "./SidebarRow.css";

const feedback = service("feedback");

const sidebarStore = service("sidebar");

const conversationsStore = service("conversations");
const unreadStore = service("unread");
const focusStore = service("focus");
const dmsStore = service("dms");
const titles = service("titles");
const usersStore = service("users");
const prefsStore = service("prefs");

export function DmRow(props: { dmId: ChannelId }) {
  const dm = createMemo(() => dmsStore.dmById(props.dmId));
  const user = createMemo(() => {
    const id = dm()?.userId;
    return id ? usersStore.userById(id) : undefined;
  });
  const members = createMemo(() =>
    (dm()?.memberIds ?? []).map((id) => usersStore.userById(id)).filter((u) => u !== undefined),
  );
  const name = createMemo(() => titles.title(props.dmId));

  const ready = createMemo(() => (dm()?.userId ? !!user() : members().length > 0));

  const isActive = createMemo(
    () => sidebarStore.nav() === "home" && conversationsStore.isOpenInAnyPane(props.dmId, "dm"),
  );
  const muted = createMemo(() => prefsStore.isChannelMuted(props.dmId));
  const ctxMenu = useContextMenu();

  return (
    <Show when={ready()}>
      <div class="sidebar-row-wrap">
        <SplitNavigation onSplit={() => openConversationInSplit(props.dmId)}>
          <button
            {...conversationDragSource(props.dmId)}
            class={[
              "sidebar-row btn-reset flex-align-center",
              {
                active: isActive(),
                muted: muted(),
                unread:
                  unreadStore.isChannelUnread(props.dmId) &&
                  !muted() &&
                  !focusStore.has(UNREAD_MARKS),
              },
            ]}
            data-channel-id={props.dmId}
            data-nav-row
            onClick={() => conversationsStore.setActiveView({ id: props.dmId, kind: "dm" })}
            onContextMenu={ctxMenu.open}
            tabindex={-1}
            type="button"
          >
            <Show fallback={<AvatarStack max={3} size="small" users={members()} />} when={user()}>
              {(u) => <Avatar showPresence size="small" user={u()} />}
            </Show>
            <span class="sidebar-row-name truncate">{name()}</span>
            <SidebarRowEnd id={props.dmId} kind="dm" mentions={dm()?.mentions} />
          </button>
        </SplitNavigation>
        <IconButton
          class="sidebar-row-close hover-hl"
          disabled={dmsStore.isCloseDmPending(props.dmId)}
          icon="close"
          iconSize={12}
          aria-label="Close conversation"
          onClick={(e) => {
            e.stopPropagation();
            void dmsStore.closeDmConversation(props.dmId);
          }}
        />
        <InlineFeedback class="sidebar-row-feedback" feedback={feedback.get(props.dmId)} />
      </div>
      <ContextMenu onClose={ctxMenu.close} open={ctxMenu.isOpen()} x={ctxMenu.x()} y={ctxMenu.y()}>
        <Slot
          channelId={props.dmId}
          channelTitle={name()}
          close={ctxMenu.close}
          isDm
          point="messages.channelMenu"
          showMoveTo
        />
      </ContextMenu>
    </Show>
  );
}
