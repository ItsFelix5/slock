import { service } from "@slock/core/solid";
import { FloatingPanel, IconButton, InlineFeedback, MenuItem, useHoverIntent } from "@slock/ui";
import { For } from "solid-js";
import { DND_ID, DURATIONS } from "../profiles";
import "./FocusButton.css";

const feedback = service("feedback");
const focus = service("focus");
const prefsStore = service("prefs");

const OPEN_DELAY = 350;
const CLOSE_DELAY = 200;

export default function FocusButton() {
  const hover = useHoverIntent(OPEN_DELAY, CLOSE_DELAY);
  let wrapRef: HTMLFieldSetElement | undefined;

  const scheduleOpen = () => {
    if (focus.isActive() || prefsStore.hasDndStatusError()) hover.cancelClose();
    else hover.scheduleOpen();
  };

  const start = (id: string, minutes?: number) => {
    if (prefsStore.isDndPending()) return;
    hover.close();
    focus.activate(id, minutes);
  };

  return (
    <fieldset
      aria-busy={prefsStore.isDndPending() ? "true" : "false"}
      class="focus-btn-wrap"
      disabled={prefsStore.isDndPending()}
      onBlur={hover.scheduleClose}
      onFocus={scheduleOpen}
      onMouseEnter={scheduleOpen}
      onMouseLeave={hover.scheduleClose}
      ref={wrapRef}
    >
      <IconButton
        class="sidebar-global-search-btn icon-shift"
        disabled={prefsStore.isDndPending()}
        icon={focus.isActive() ? "moon-filled" : "moon"}
        onClick={() => {
          hover.close();
          if (prefsStore.hasDndStatusError()) prefsStore.retryDndStatus();
          else if (focus.isActive()) focus.deactivate();
          else start(DND_ID);
        }}
      />
      <InlineFeedback class="focus-btn-feedback" feedback={feedback.get("dnd")} />
      <FloatingPanel
        anchor={() => wrapRef}
        class="menu-panel focus-panel"
        onMouseEnter={hover.cancelClose}
        onMouseLeave={hover.scheduleClose}
        onAnchorLost={hover.close}
        open={hover.open()}
      >
        <For each={DURATIONS}>
          {(duration) => (
            <MenuItem onClick={() => start(DND_ID, duration.minutes)}>{duration.label}</MenuItem>
          )}
        </For>
        <For each={focus.savedProfiles()}>
          {(profile) => <MenuItem onClick={() => start(profile.id)}>{profile.name}</MenuItem>}
        </For>
      </FloatingPanel>
    </fieldset>
  );
}
