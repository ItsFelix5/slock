import { service } from "@slock/core/solid";
import { createTypeahead } from "@slock/plugins/query/client/api";
import { type EntryState, isWaiting } from "@slock/resource";
import type { ChannelId, User, UserId } from "@slock/types";
import { isNearScrollEnd } from "@slock/ui";
import { createEffect, createMemo, createSignal, untrack } from "solid-js";
import { createHeadcount } from "./headcount";
import {
  adding,
  type MemberFilter,
  type MembersArg,
  memberKey,
  memberMatches,
  memberPages,
  promoting,
  removing,
} from "./store";

const dialogs = service("shell.dialogs");

const channelsStore = service("channels");
const usersStore = service("users");

const SCROLL_LOAD_THRESHOLD = 160;
const MEMBER_SEARCH_DELAY_MS = 250;

const awaiting = (state: EntryState<unknown>) =>
  isWaiting(state) || (state.data === undefined && state.refreshing);

export function createChannelMembers(deps: {
  channelId: () => ChannelId;
  channelName: () => string;
  groupChat: () => boolean;
  list: () => HTMLElement | undefined;
  onMembersChanged?: () => void;
}) {
  const [query, setQuery] = createSignal("");
  const [filter, setFilter] = createSignal<MemberFilter>("people");
  const headcount = createHeadcount(() => (deps.groupChat() ? undefined : deps.channelId()));

  const pageArg = createMemo((): MembersArg | undefined => {
    const current = filter();
    if (current !== "people" && current !== "apps") return;
    const mixed = current === "people" && deps.groupChat();
    return { channelId: deps.channelId(), filter: mixed ? "everyone" : current };
  });
  const page = memberPages.state(pageArg);
  const managers = channelsStore.channelManagersState(() =>
    deps.groupChat() ? undefined : deps.channelId(),
  );
  const isManager = (id: UserId) => !!managers().data?.has(id);

  const filterCount = (f: MemberFilter) => {
    if (f === "people") return headcount.counts()?.people;
    if (f === "online") return headcount.online();
    if (f === "managers") return managers().data?.size;
    return headcount.counts()?.apps;
  };

  const listedIds = () => {
    if (filter() === "online") return headcount.onlineIds() ?? [];
    return filter() === "managers" ? [...(managers().data ?? [])] : undefined;
  };
  const visibleMembers = createMemo(() => {
    const ids = listedIds();
    if (!ids) return page().data?.items ?? [];
    return ids.map((id) => usersStore.userById(id)).filter((u) => u !== undefined);
  });
  const searchActive = () => filter() === "people" && !!query().trim();
  const memberSearch = createTypeahead(memberMatches, {
    arg: (term) => ({ channelId: deps.channelId(), directory: !deps.groupChat(), term }),
    delay: MEMBER_SEARCH_DELAY_MS,
    empty: { directory: [], inChannel: [] },
  });
  const activeSearchTerm = () => (searchActive() ? query() : "");
  createEffect(activeSearchTerm, (term) => {
    memberSearch.set(term);
  });
  const filteredMembers = createMemo(() => {
    if (searchActive()) return memberSearch.value().inChannel;
    const q = query().trim().toLowerCase();
    return q ? visibleMembers().filter((u) => u.name.toLowerCase().includes(q)) : visibleMembers();
  });

  const isLoading = createMemo(() => {
    const arg = pageArg();
    if (arg) return awaiting(page()) || memberPages.loadingMore(arg);
    if (filter() === "managers") return awaiting(managers());
    return !!headcount.onlineIds()?.length && visibleMembers().length === 0;
  });
  const loadError = createMemo(() => {
    if (searchActive()) return memberSearch.failed();
    const arg = pageArg();
    if (arg) return !!page().error || memberPages.moreFailed(arg);
    return filter() === "managers" && !!managers().error;
  });
  const retryLoad = () => {
    if (searchActive()) return memberSearch.retry();
    const arg = pageArg();
    if (!arg) void channelsStore.ensureChannelManagers(deps.channelId()).catch(() => {});
    else if (page().error) void memberPages.refresh(arg).catch(() => {});
    else void memberPages.more(arg);
  };
  const loadErrorLabel = () => {
    if (filter() === "managers") return "channel managers";
    return filter() === "apps" ? "apps" : "members";
  };
  const nextPageArg = createMemo(() => {
    const arg = pageArg();
    return arg && page().data?.next !== undefined && !memberPages.loadingMore(arg)
      ? arg
      : undefined;
  });
  const loadMoreAtBottom = (el: HTMLElement) =>
    untrack(() => {
      const arg = nextPageArg();
      if (arg && isNearScrollEnd(el, SCROLL_LOAD_THRESHOLD)) void memberPages.more(arg);
    });
  createEffect(
    () => {
      const arg = nextPageArg();
      return {
        arg: arg && !memberPages.moreFailed(arg) ? arg : undefined,
        list: deps.list(),
        pages: page().data?.pages,
      };
    },
    ({ arg, list }) => {
      if (arg && list) loadMoreAtBottom(list);
    },
  );

  const nonMembers = createMemo(() => {
    if (!searchActive()) return [];
    const results = memberSearch.value();
    const inChannel = new Set(results.inChannel.map((u) => u.id));
    return results.directory.filter((u) => !inChannel.has(u.id));
  });

  const showSearching = () => memberSearch.searching() && searchActive();
  const showEmpty = () =>
    !(isLoading() || loadError() || showSearching()) &&
    filteredMembers().length === 0 &&
    nonMembers().length === 0;
  const emptyLabel = () => {
    if (query().trim()) return "No matches.";
    if (filter() === "managers") return "No channel managers.";
    if (filter() === "online") return "Nobody online.";
    return filter() === "apps" ? "No apps in this channel." : "No members.";
  };

  const changeMembership = async (change: typeof adding, user: User) => {
    if (await change.run({ channelId: deps.channelId(), user })) deps.onMembersChanged?.();
  };

  async function removeMember(user: User) {
    if (removing.pending(memberKey(deps.channelId(), user.id))) return;
    const confirmed = await dialogs.confirm({
      confirmLabel: "Remove",
      danger: true,
      message: `Remove ${user.name} from #${deps.channelName()}?`,
    });
    if (confirmed) await changeMembership(removing, user);
  }

  return {
    addPerson: (user: User) => changeMembership(adding, user),
    emptyLabel,
    filter,
    filterCount,
    filteredMembers,
    isAdding: (id: UserId) => adding.pending(memberKey(deps.channelId(), id)),
    isLoading,
    isManager,
    isPromoting: (id: UserId) => promoting.pending(memberKey(deps.channelId(), id)),
    isRemoving: (id: UserId) => removing.pending(memberKey(deps.channelId(), id)),
    loadError,
    loadErrorLabel,
    loadMoreAtBottom,
    makeManager: (user: User) => promoting.run({ channelId: deps.channelId(), user }),
    nonMembers,
    query,
    removeMember,
    retryLoad,
    setFilter: (next: MemberFilter) => setFilter(next),
    setQuery: (next: string) => setQuery(next),
    showEmpty,
    showSearching,
  };
}
