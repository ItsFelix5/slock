import { service } from "@slock/core/solid";
import type { ChannelMessageTarget, View } from "@slock/plugins/conversations/client/api/types";
import type { ChannelId, Message, Ts } from "@slock/types";
import { createEffect, createSignal, untrack } from "solid-js";
import { includesTs } from "./api/groupedMessages";
import type { FeedScroll } from "./api/pane/scroll/feedScroll";
import { initialLandingState, type LandingStep, planLanding } from "./lib/landingPlan";
import { tsFromMs, tsToMs } from "./lib/tsTime";
import { findUnreadDividerIndex } from "./lib/unreadDivider";

const feedback = service("feedback");
const unreadStore = service("unread");
const messagesStore = service("messages");
const scrollAnchors = service("messages.anchors");

export function createMessageListLanding(deps: {
  clearMessageTarget: () => void;
  feed: FeedScroll;
  messages: () => Message[];
  messageTarget: () => ChannelMessageTarget | null;
  onViewSwitch: () => void;
  paneView: () => View | null;
}) {
  const { feed } = deps;
  let state = initialLandingState;
  // Landed at the bottom before the unread state was known; it must not count as read.
  const [provisional, setProvisional] = createSignal(false);
  const [landedTs, setLandedTs] = createSignal<Ts | undefined>(undefined, { equals: false });

  const landOnBottom = () => {
    feed.land({ at: "bottom" });
    setLandedTs(deps.messages().at(-1)?.ts);
  };

  const landOnRow = (ts: Ts) => {
    feed.land({ at: "row", ts, align: "start" });
    setLandedTs(ts);
  };

  const jumpToMessage = (ts: Ts) => {
    feed.jumpTo(ts);
    setLandedTs(ts);
  };

  function landOnDivider(view: View, anchor: number, windowLoaded: boolean) {
    const msgs = deps.messages();
    const [first] = msgs;
    const anchorAboveWindow = first && tsToMs(first.ts) > anchor;
    if (!windowLoaded && anchorAboveWindow && messagesStore.hasMoreHistory(view.id)) {
      void loadWindowAroundAnchor(view, anchor);
      return;
    }
    const dividerTs = msgs[findUnreadDividerIndex(msgs, anchor)]?.ts;
    if (dividerTs) landOnRow(dividerTs);
    else landOnBottom();
  }

  async function loadWindowAroundAnchor(view: View, anchor: number) {
    if (untrack(feed.ready)) feed.reset();
    const ok = await messagesStore.jumpToTs(view.id, tsFromMs(anchor));
    if (ok) await messagesStore.loadNewerMessages(view.id);
    if (deps.paneView()?.id !== view.id || deps.messageTarget()?.channelId === view.id) return;
    landOnDivider(view, anchor, true);
  }

  function landOnRememberedOrBottom(view: View) {
    const remembered = scrollAnchors.get(view.id);
    if (remembered && deps.messages().some((m) => includesTs(m, remembered.ts)))
      feed.land({ at: "offset", ...remembered });
    else landOnBottom();
  }

  function landOnFirstMessage(jump: (viewId: ChannelId) => Promise<boolean>) {
    const view = deps.paneView();
    if (!view) return;
    void jump(view.id).then((ok) => {
      const [first] = deps.messages();
      if (ok && first && deps.paneView()?.id === view.id) landOnRow(first.ts);
    });
  }

  function run(view: View, step: LandingStep) {
    if (step.kind === "land-target") {
      setProvisional(false);
      deps.clearMessageTarget();
      if (step.reloaded || !untrack(feed.ready))
        feed.land({ at: "row", ts: step.target.ts, align: "center", flash: true });
      else feed.jumpTo(step.target.ts);
      setLandedTs(step.target.ts);
    } else if (step.kind === "request-target") {
      void messagesStore
        .ensureChannelMessage(step.target.channelId, step.target.ts)
        .then((found) => {
          if (found || deps.messageTarget() !== step.target) return;
          deps.clearMessageTarget();
          feedback.flash("navigation", "Couldn't find that message.", "error");
        });
    } else if (step.kind === "land-provisional") {
      setProvisional(true);
      landOnRememberedOrBottom(view);
    } else if (step.kind === "land-initial") {
      if (untrack(provisional)) {
        setProvisional(false);
        if (step.anchor === undefined) return;
        feed.reset();
      }
      if (step.anchor === undefined) landOnRememberedOrBottom(view);
      else landOnDivider(view, step.anchor, false);
    }
  }

  createEffect(
    () => {
      const view = deps.paneView();
      const msgs = deps.messages();
      const target = deps.messageTarget();
      return {
        anchor: view ? unreadStore.unreadDividerTsForChannel(view.id) : undefined,
        hasElement: !!feed.element(),
        hasMessages: msgs.length > 0,
        hasNewer: !!view && messagesStore.hasNewerHistory(view.id),
        target,
        targetLoaded: !!target && msgs.some((m) => includesTs(m, target.ts)),
        view,
        viewId: view?.id,
      };
    },
    ({ anchor, hasElement, hasMessages, hasNewer, target, targetLoaded, view, viewId }) => {
      untrack(() => {
        const {
          state: next,
          step,
          viewSwitched,
        } = planLanding(state, {
          anchor,
          hasElement,
          hasMessages,
          hasNewer,
          provisional: provisional(),
          target,
          targetLoaded,
          viewId,
        });
        state = next;
        if (viewSwitched) {
          setProvisional(false);
          deps.onViewSwitch();
        }
        if (view) run(view, step);
      });
    },
  );

  const unreadAnchor = () => {
    const view = deps.paneView();
    const anchor = view ? unreadStore.unreadDividerTsForChannel(view.id) : undefined;
    return anchor !== undefined && Number.isFinite(anchor) ? anchor : undefined;
  };

  async function jumpToLatest() {
    const view = deps.paneView();
    if (!view) return;
    if (messagesStore.hasNewerHistory(view.id)) await messagesStore.loadRecentHistory(view.id);
    if (deps.paneView()?.id === view.id) landOnBottom();
  }

  function jumpToUnread() {
    const view = deps.paneView();
    const anchor = unreadAnchor();
    if (view && anchor !== undefined) landOnDivider(view, anchor, false);
  }

  return {
    hasUnread: () => unreadAnchor() !== undefined,
    jumpToLatest,
    jumpToUnread,
    jumpToBeginning: () => landOnFirstMessage(messagesStore.jumpToBeginning),
    jumpToDate: (dateMs: number) =>
      landOnFirstMessage((viewId) => messagesStore.jumpToDate(viewId, dateMs)),
    jumpToMessage,
    landedTs,
    provisional,
    settleProvisional: () => setProvisional(false),
  };
}
