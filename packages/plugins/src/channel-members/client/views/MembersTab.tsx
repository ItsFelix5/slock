import { sameItems } from "@slock/core";
import { service } from "@slock/core/solid";
import type { ChannelId, User } from "@slock/types";
import {
  Avatar,
  Button,
  createCopyFeedback,
  IconButton,
  initRovingTabIndexDefault,
  SegmentedControl,
} from "@slock/ui";
import type { JSX } from "@solidjs/web";
import { createMemo, createSignal, For, Show } from "solid-js";
import { createChannelMembers } from "../channelMembers";
import type { MemberFilter } from "../store";
import { watchPresence } from "../watchPresence";
import GroupAddPeople from "./GroupAddPeople";

import "@slock/plugins/channel-details/client/api/ChannelDetails.css";
import "./MembersTab.css";
import "./OnlineCount.css";

const feedback = service("feedback");

const usersStore = service("users");
const dmsStore = service("dms");

const MEMBER_FILTERS: { key: MemberFilter; label: string }[] = [
  { key: "people", label: "People" },
  { key: "online", label: "Online" },
  { key: "managers", label: "Managers" },
  { key: "apps", label: "Apps" },
];

function MemberRow(props: { action?: JSX.Element; isManager: boolean; user: User }) {
  return (
    <div class="channel-details-member flex-align-center">
      <button
        class="channel-details-member-main btn-reset flex-align-center"
        data-nav-row
        onClick={() => usersStore.openUserProfile(props.user.id)}
        tabindex={-1}
        type="button"
      >
        <Avatar
          showPresence
          size="small"
          user={{ ...props.user, presence: usersStore.knownPresence(props.user.id) }}
        />
        <span class="channel-details-member-name truncate">{props.user.name}</span>
        <Show when={props.isManager}>
          <span class="channel-details-member-badge">Manager</span>
        </Show>
        <Show when={props.user.isBot}>
          <span class="channel-details-member-badge">APP</span>
        </Show>
      </button>
      {props.action}
    </div>
  );
}

export default function MembersTab(props: {
  channelId: ChannelId;
  channelName: string;
  groupChat: boolean;
  onMembersChanged?: () => void;
}) {
  const [list, setList] = createSignal<HTMLDivElement>();
  const members = createChannelMembers({
    channelId: () => props.channelId,
    channelName: () => props.channelName,
    groupChat: () => props.groupChat,
    list,
    onMembersChanged: () => props.onMembersChanged?.(),
  });
  const canManage = () => {
    const me = usersStore.currentUser();
    return !!me && members.isManager(me.id);
  };
  const [copiedKey, copy] = createCopyFeedback(1200, () =>
    feedback.flash(props.channelId, "Couldn't copy the member list.", "error"),
  );
  watchPresence(
    createMemo(() => [...members.filteredMembers(), ...members.nonMembers()].map((u) => u.id), {
      equals: sameItems,
    }),
  );
  initRovingTabIndexDefault(list, () => [...members.filteredMembers(), ...members.nonMembers()]);

  return (
    <>
      <div class="channel-details-members-toolbar flex-align-center">
        <Show when={!props.groupChat}>
          <SegmentedControl class="channel-details-member-filter">
            <For each={MEMBER_FILTERS}>
              {(f) => (
                <Show when={f.key !== "online" || members.filterCount(f.key) !== undefined}>
                  <button
                    class={["segmented-control-btn", { active: members.filter() === f.key }]}
                    onClick={() => members.setFilter(f.key)}
                    type="button"
                  >
                    <span class={{ "channel-online-count": f.key === "online" }}>{f.label}</span>
                    <Show when={members.filterCount(f.key) !== undefined}>
                      <span class="channel-details-filter-count">{members.filterCount(f.key)}</span>
                    </Show>
                  </button>
                </Show>
              )}
            </For>
          </SegmentedControl>
        </Show>
        <IconButton
          class="channel-details-copy-btn"
          disabled={members.filteredMembers().length === 0}
          icon={copiedKey() === "members" ? "check" : "copy"}
          iconSize={15}
          aria-label="Copy members"
          onClick={() =>
            void copy(
              members
                .filteredMembers()
                .map((u) => `<@${u.id}>`)
                .join(" "),
              "members",
            )
          }
        />
      </div>
      <Show when={props.groupChat}>
        <GroupAddPeople
          channelId={props.channelId}
          memberIds={dmsStore.dmById(props.channelId)?.memberIds ?? []}
        />
      </Show>
      <input
        class="text-field"
        onInput={(e) => members.setQuery(e.currentTarget.value)}
        placeholder="Find members"
        type="text"
        value={members.query()}
      />
      <Show when={members.loadError()}>
        <div class="channel-details-members-error flex-center gap-sm">
          <span>Couldn't load {members.loadErrorLabel()}.</span>
          <Button disabled={members.isLoading()} onClick={members.retryLoad} size="sm">
            Try again
          </Button>
        </div>
      </Show>
      <div
        class="channel-details-member-list flex-col"
        onScroll={(e) => members.loadMoreAtBottom(e.currentTarget)}
        ref={setList}
      >
        <For each={members.filteredMembers()}>
          {(u) => (
            <MemberRow
              action={
                <Show when={canManage()}>
                  <Show when={!members.isManager(u.id)}>
                    <IconButton
                      class="channel-details-member-promote busy"
                      disabled={members.isPromoting(u.id)}
                      icon="key"
                      iconSize={14}
                      label="Make channel manager"
                      onClick={() => members.makeManager(u)}
                    />
                  </Show>
                  <Show when={u.id !== usersStore.currentUserId()}>
                    <IconButton
                      class="channel-details-member-remove busy"
                      disabled={members.isRemoving(u.id)}
                      icon="close-filled"
                      iconSize={14}
                      aria-label="Remove from channel"
                      onClick={() => members.removeMember(u)}
                    />
                  </Show>
                </Show>
              }
              isManager={members.isManager(u.id)}
              user={u}
            />
          )}
        </For>
        <Show when={members.nonMembers().length > 0}>
          <div class="channel-details-member-divider">Not in this channel</div>
          <For each={members.nonMembers()}>
            {(u) => (
              <MemberRow
                action={
                  <IconButton
                    class="channel-details-member-add busy"
                    disabled={members.isAdding(u.id)}
                    icon="user-add"
                    iconSize={14}
                    aria-label="Add to channel"
                    onClick={() => members.addPerson(u)}
                  />
                }
                isManager={false}
                user={u}
              />
            )}
          </For>
        </Show>
        <Show when={members.showEmpty()}>
          <p class="channel-details-empty">{members.emptyLabel()}</p>
        </Show>
        <Show when={members.isLoading()}>
          <div class="channel-details-member-placeholder">Loading…</div>
        </Show>
        <Show when={members.showSearching()}>
          <div class="channel-details-member-placeholder">Searching…</div>
        </Show>
      </div>
    </>
  );
}
