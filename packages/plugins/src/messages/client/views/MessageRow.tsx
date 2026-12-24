import { Isolated, maybeService, Slot, service } from "@slock/core/solid";
import type { ChannelId, Message, Ts } from "@slock/types";
import { ContextMenu, useContextMenu } from "@slock/ui";
import { createMemo, createSignal, Show } from "solid-js";
import { deletedThreadSize, retainsDeleted } from "../api/deletedMessages";
import type { OpenThreadHandler } from "../api/messageFocus";
import { isMessageBackgroundContextMenu } from "../messageContextMenuTarget";
import RowReferences from "./parts/RowReferences";
import "./MessageList.css";
import { MenuActions } from "../api/messageActionSlots";
import { resolveAuthorDisplayName, resolveProfileUserId } from "../api/messageAuthor";
import { resolveMessageContent, resolveMessageNeighbors } from "../lib/messageRenderState";
import { createRowEngagement } from "./createRowEngagement";
import AuthoredMessage from "./parts/AuthoredMessage";
import BrokenMessageRow from "./parts/BrokenMessageRow";
import DeletedMessage from "./parts/DeletedMessage";
import DeletedOriginals from "./parts/DeletedOriginals";
import MessageActionsBar from "./parts/MessageActionsBar";
import { MessageDayDivider, RepliesDivider } from "./parts/messageDividers";
import SystemMessageContent from "./parts/SystemMessageContent";

const unreadStore = service("unread");
const usersStore = service("users");

const pinned = maybeService("pins");

const later = maybeService("later");

type MessageRowProps = {
  message: Message;
  messages: Message[];
  prev: () => Message | undefined;
  messageByTs: () => Map<Ts, Message>;
  channelId: ChannelId;
  threadTs?: Ts;
  onOpenThread?: OpenThreadHandler;
  onReplyLink?: (msg: Message) => void;
  onJumpToMessage?: (ts: Ts) => void;
  index: () => number;
  focusedTs?: () => Ts | null;
  editingTs?: () => Ts | null;
  onStartEdit?: (ts: Ts) => void;
  onStopEdit?: () => void;
  reactionPickerTs?: () => Ts | null;
  onToggleReactionPicker?: (ts: Ts) => void;
  moreMenuTs?: () => Ts | null;
  onToggleMoreMenu?: (ts: Ts) => void;
};

export default function MessageRow(props: MessageRowProps) {
  return (
    <Isolated fallback={<BrokenMessageRow ts={props.message.ts} />} name="message row">
      <MessageRowContent {...props} />
    </Isolated>
  );
}

function MessageRowContent(props: MessageRowProps) {
  const msg = () => props.message;
  const isPinned = () => !!pinned()?.isMessagePinned(props.channelId, msg().ts);
  const content = createMemo(() =>
    resolveMessageContent(msg(), {
      channelId: props.channelId,
      hasOpenThread: !!props.onOpenThread,
      messages: () => props.messages,
      threadTs: props.threadTs,
    }),
  );
  const neighbors = createMemo(() =>
    resolveMessageNeighbors(msg(), props.prev(), content(), {
      channelId: props.channelId,
      isPinned: isPinned(),
      messages: () => props.messages,
      threadTs: props.threadTs,
      unreadDividerTs: unreadStore.unreadDividerTsForChannel(props.channelId),
    }),
  );
  const dayChanged = () => neighbors().dayChanged;
  const showUnreadDivider = () => neighbors().showUnreadDivider;
  const showRepliesDivider = () => neighbors().showRepliesDivider;
  const visibleAttachments = () => content().visibleAttachments;
  const sameAuthorAsPrev = () => neighbors().sameAuthorAsPrev;
  const displayName = () => {
    const id = resolveProfileUserId(msg());
    return resolveAuthorDisplayName(
      msg(),
      id ? usersStore.userById(id)?.name : undefined,
      "Unknown",
    );
  };
  const isEditing = () => props.editingTs?.() === msg().ts;
  const focused = () => props.focusedTs?.() === msg().ts;
  const ctxMenu = useContextMenu();

  const saved = () => !!later()?.isSavedForLater(props.channelId, msg().ts);
  const { engaged, events: rowEvents, keyboardFocus, rowRef } = createRowEngagement();
  const [revealed, setRevealed] = createSignal(false);
  const collapsed = () => !!msg().deleted && !revealed();
  const isSystem = () => msg().kind === "system";
  const showActions = () =>
    !isSystem() &&
    (engaged() ||
      focused() ||
      props.reactionPickerTs?.() === msg().ts ||
      props.moreMenuTs?.() === msg().ts);

  const replies = () => (
    <Slot
      attachments={visibleAttachments()}
      channelId={props.channelId}
      isEditing={isEditing()}
      msg={msg()}
      onOpenThread={props.onOpenThread}
      point="messages.replies"
      threadTs={props.threadTs}
    />
  );

  return (
    <>
      <MessageDayDivider day={msg().day} dayChanged={dayChanged()} unread={showUnreadDivider()} />
      <div
        class={[
          "message-row-group",
          {
            compact: !msg().deleted && sameAuthorAsPrev(),
            deleted: msg().deleted,
            ephemeral: msg().isEphemeral,
            "has-actions": showActions(),
            "is-first-message": props.index() === 0,
            "kb-row": keyboardFocus() === "row",
            "kb-within": keyboardFocus() === "within",
            pending: msg().pending,
            saved: saved(),
            system: isSystem() || !!msg().deleted,
          },
        ]}
      >
        <Show when={!collapsed()}>
          <RowReferences
            channelId={props.channelId}
            content={content()}
            messageByTs={props.messageByTs}
            msg={msg()}
            onJumpToMessage={props.onJumpToMessage}
            onOpenThread={props.onOpenThread}
          />
        </Show>
        <div
          class="message-row"
          data-grouped-ts={msg()
            .grouped?.map((member) => member.ts)
            .join(" ")}
          data-message-ts={msg().ts}
          {...rowEvents}
          ref={rowRef}
          onContextMenu={(e) => {
            if (isEditing()) return;
            if (!isMessageBackgroundContextMenu(e)) return;
            ctxMenu.open(e);
          }}
          tabindex={focused() ? 0 : -1}
        >
          <Show when={showActions()}>
            <MessageActionsBar
              channelId={props.channelId}
              moreMenuTs={() => props.moreMenuTs?.() ?? null}
              msg={msg()}
              onEditRequest={() => props.onStartEdit?.(msg().ts)}
              onOpenThread={props.onOpenThread}
              onReplyLink={props.onReplyLink}
              onToggleMoreMenu={(ts) => props.onToggleMoreMenu?.(ts)}
              onToggleReactionPicker={(ts) => props.onToggleReactionPicker?.(ts)}
              reactionPickerTs={() => props.reactionPickerTs?.() ?? null}
              rowFocused={focused}
              threadTs={props.threadTs}
            />
            <Show when={ctxMenu.isOpen()}>
              <ContextMenu onClose={ctxMenu.close} open x={ctxMenu.x()} y={ctxMenu.y()}>
                <MenuActions
                  channelId={props.channelId}
                  close={ctxMenu.close}
                  msg={msg()}
                  onEditRequest={() => props.onStartEdit?.(msg().ts)}
                  onOpenThread={props.onOpenThread}
                  onReplyLink={props.onReplyLink}
                  threadTs={props.threadTs}
                />
              </ContextMenu>
            </Show>
          </Show>
          <Show
            fallback={
              <DeletedMessage
                author={displayName()}
                count={msg().grouped?.length ?? 1}
                expanded={revealed()}
                isThread={deletedThreadSize(msg()) > 0}
                onToggle={retainsDeleted(msg()) ? () => setRevealed((open) => !open) : undefined}
                originals={
                  <Show when={revealed()}>
                    <DeletedOriginals
                      channelId={props.channelId}
                      messages={props.messages}
                      onOpenThread={props.onOpenThread}
                      originals={msg().grouped ?? [msg()]}
                      threadTs={props.threadTs}
                    />
                  </Show>
                }
                ts={msg().ts}
              >
                {replies()}
              </DeletedMessage>
            }
            when={!msg().deleted}
          >
            <Show
              fallback={<SystemMessageContent channelId={props.channelId} msg={msg()} />}
              when={!isSystem()}
            >
              <AuthoredMessage
                channelId={props.channelId}
                content={content()}
                focused={focused()}
                isEditing={isEditing()}
                msg={msg()}
                onOpenThread={props.onOpenThread}
                onStopEdit={props.onStopEdit}
                showMeta={!sameAuthorAsPrev()}
                threadTs={props.threadTs}
              >
                {replies()}
              </AuthoredMessage>
            </Show>
          </Show>
        </div>
      </div>
      <Show when={showRepliesDivider()}>
        <RepliesDivider count={neighbors().repliesCount} day={neighbors().repliesDividerDay} />
      </Show>
    </>
  );
}
