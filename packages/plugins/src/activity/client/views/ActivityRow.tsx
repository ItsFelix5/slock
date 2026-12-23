import { Mrkdwn } from "@slock/blockkit";
import { maybeService, service } from "@slock/core/solid";
import ReactionRow from "@slock/plugins/reactions/client/api/ReactionRow";
import { SplitNavigation } from "@slock/plugins/shell/client/api/SplitNavigation";
import type { ActivityItem, Ts } from "@slock/types";
import { ContextMenu, Icon, NavRow, useContextMenu } from "@slock/ui";
import { createMemo, createSignal, For, Show } from "solid-js";
import "./ActivityRow.css";
import ActivityAvatar from "./ActivityAvatar";
import ActivityHeadline from "./ActivityHeadline";
import { ActivityRowActions } from "./ActivityRowActions";
import ActivityRowMenuItems from "./ActivityRowMenuItems";
import ActivityTimelineRow from "./ActivityTimelineRow";
import "./ActivityThread.css";
import { defined } from "@slock/core";
import { hasChannel, rowTarget } from "../kinds";
import { createActivityRowDisplay } from "./activityRowDisplay";
import { openActivityRow } from "./activityRowOpen";
import { ActivityMessageText } from "./activityThreadMessage";
import { createActivityTimeline, type TimelineEntry } from "./activityTimeline";

const messageLinks = service("message-links");
const usersStore = service("users");
const messagesStore = service("messages");
const activityStore = service("activity");

const later = maybeService("later");

export interface ActivityRow {
  isThread: boolean;
  items: ActivityItem[];
  key: string;
}

export default function ActivityRow(props: {
  row: ActivityRow;
  onSeen: (items: readonly ActivityItem[]) => void;
}) {
  const [expanded, setExpanded] = createSignal(false);
  const ctxMenu = useContextMenu();
  const latest = createMemo(() => defined(props.row.items[0]));
  const isThreadGroup = () => props.row.isThread;
  const threadTs = createMemo(() => latest().threadTs ?? latest().ts);
  const saveTarget = createMemo(() => rowTarget(props.row));
  const isSaved = createMemo(
    () => !!later()?.isSavedForLater(saveTarget().channelId, saveTarget().ts),
  );
  const savePending = createMemo(
    () =>
      !!later()?.laterLoading() ||
      !!later()?.isSaveForLaterPending(saveTarget().channelId, saveTarget().ts),
  );

  const display = createActivityRowDisplay({ items: () => props.row.items, latest });
  const isReminder = () => latest().activityType === "saved_reminder";
  const isEmptyReminder = () => {
    const { attachments, blocks, files, text } = latest();
    return isReminder() && !(text || attachments?.length || blocks?.length || files?.length);
  };
  const { isArchived, isUnread, reactedMessage, reactions, replierIds } = display;
  const isReactionGroup = createMemo(() => latest().kind === "reaction" && replierIds().length > 1);

  const {
    earlierMessageCount,
    entryAttachments,
    entryAuthor,
    entryBlocks,
    entryFiles,
    entryText,
    entryUnread,
    firstTimelineTs,
    lastTimelineTs,
    olderEntries,
    visibleEntries,
  } = createActivityTimeline({
    currentUserId: () => usersStore.currentUserId(),
    expanded,
    isThreadGroup,
    items: () => props.row.items,
    latest,
    threadTs,
  });

  const openRow = () => openActivityRow(props.row, false);
  const openRowInSplit = () => openActivityRow(props.row, true);

  const openThreadTs = (ts: Ts) => {
    messageLinks.openChannelPeek(latest().channelId, threadTs(), ts);
  };

  const openThreadInSplit = (ts: Ts) => {
    messageLinks.openThread(latest().channelId, threadTs(), ts, { pinned: true });
  };

  const renderEntry = (entry: TimelineEntry) => (
    <SplitNavigation onSplit={() => openThreadInSplit(entry.ts)}>
      <ActivityTimelineRow
        attachments={entryAttachments(entry)}
        author={entryAuthor(entry)}
        blocks={entryBlocks(entry)}
        channelId={latest().channelId}
        files={entryFiles(entry)}
        isFirst={entry.ts === firstTimelineTs()}
        isLast={entry.ts === lastTimelineTs()}
        isRoot={entry.isRoot}
        message={entry.message}
        onOpen={() => openThreadTs(entry.ts)}
        text={entryText(entry)}
        threadTs={threadTs()}
        ts={entry.ts}
        unread={entryUnread(entry)}
      />
    </SplitNavigation>
  );

  return (
    <article class="activity-item-wrap">
      <div
        class={[
          "activity-item",
          {
            "activity-item-thread": isThreadGroup(),
            active: activityStore.currentRowKey() === props.row.key,
            unread: isUnread(),
          },
        ]}
      >
        <SplitNavigation onSplit={openRowInSplit}>
          <NavRow
            class="activity-item-summary"
            data-activity-row
            onActivate={openRow}
            onContextMenu={ctxMenu.open}
            tabindex={-1}
          >
            <ActivityAvatar
              display={display}
              grouped={isThreadGroup() || isReactionGroup()}
              latest={latest()}
            />
            <span class="activity-body">
              <ActivityHeadline
                count={props.row.items.length}
                display={display}
                isReactionGroup={isReactionGroup()}
                isThreadGroup={isThreadGroup()}
                latest={latest()}
              />
              <Show when={latest().reminderNote}>
                {(note) => (
                  <span class="activity-reminder-note">
                    <Mrkdwn inline text={note()} />
                  </span>
                )}
              </Show>
              <Show when={!isThreadGroup()}>
                <span
                  class={[
                    "activity-snippet",
                    {
                      "activity-snippet-reminder": isReminder() && !latest().reminderNote,
                    },
                  ]}
                >
                  <Show
                    fallback={
                      hasChannel(latest()) ? "Message unavailable" : "Couldn't load this reminder"
                    }
                    when={!isEmptyReminder()}
                  >
                    <ActivityMessageText
                      attachments={latest().attachments}
                      author={latest()}
                      blocks={latest().blocks}
                      channelId={latest().channelId}
                      files={latest().files}
                      text={latest().text}
                      threadTs={latest().threadTs}
                      ts={latest().ts}
                    />
                  </Show>
                </span>
              </Show>
            </span>
          </NavRow>
        </SplitNavigation>

        <Show when={!isThreadGroup() && reactions().length > 0}>
          <SplitNavigation onSplit={openRowInSplit}>
            <div class="activity-reaction-slot" data-nav-row onClick={openRow}>
              <ReactionRow
                onToggle={(name) => {
                  const msg = reactedMessage();
                  if (msg) messagesStore.reactToMessage(latest().channelId, msg, name);
                }}
                reactions={reactions()}
              />
            </div>
          </SplitNavigation>
        </Show>

        <Show when={isThreadGroup()}>
          <div class="activity-thread-timeline flex-col">
            <Show when={earlierMessageCount() > 0 && !expanded()}>
              <button
                class="activity-read-more btn-reset"
                data-nav-row
                onClick={() => setExpanded(true)}
                tabindex="-1"
                type="button"
              >
                <Icon name="history" size={13} />
                Read {earlierMessageCount()} earlier{" "}
                {earlierMessageCount() === 1 ? "message" : "messages"}
              </button>
            </Show>
            <Show when={expanded()}>
              <For each={olderEntries()}>{renderEntry}</For>
            </Show>
            <For each={visibleEntries()}>{renderEntry}</For>
          </div>
        </Show>
      </div>

      <ActivityRowActions
        isArchived={isArchived()}
        isSaved={isSaved()}
        isThread={
          isThreadGroup() && !messagesStore.isThreadUnsubscribed(latest().channelId, threadTs())
        }
        isUnread={isUnread()}
        onArchive={() => activityStore.archiveActivity(latest())}
        onMarkRead={() => props.onSeen(props.row.items)}
        onToggleSave={
          later() && hasChannel(latest())
            ? () => later()?.toggleSaveForLater(saveTarget().channelId, saveTarget().ts)
            : undefined
        }
        onUnsubscribe={() => {
          messagesStore.unsubscribeFromThread(latest().channelId, threadTs());
          props.onSeen(props.row.items);
        }}
        savePending={savePending()}
        unsubscribePending={messagesStore.isThreadSubscriptionPending(
          latest().channelId,
          threadTs(),
        )}
      />
      <span class={["activity-unread-dot", { unread: isUnread() }]} />

      <ContextMenu onClose={ctxMenu.close} open={ctxMenu.isOpen()} x={ctxMenu.x()} y={ctxMenu.y()}>
        <ActivityRowMenuItems onClose={ctxMenu.close} onSeen={props.onSeen} row={props.row} />
      </ContextMenu>
    </article>
  );
}
