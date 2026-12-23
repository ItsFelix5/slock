import { service } from "@slock/core/solid";
import { Button, InlineFeedback, Switch } from "@slock/ui";
import { Show } from "solid-js";
import "./NotificationsTab.css";
import RowAction from "./RowAction";
import RulesSection from "./RulesSection";

const feedback = service("feedback");

const bootstrapStore = service("bootstrap");
const prefsStore = service("prefs");

const notifications = service("notifications");

export default function NotificationsTab() {
  return (
    <>
      <h2>Notifications</h2>

      <Show when={bootstrapStore.userPrefs().error}>
        <div class="settings-preferences-error flex-between">
          <span>Couldn't load your saved preferences. Changes are disabled to protect them.</span>
          <Button
            disabled={bootstrapStore.userPrefs().refreshing}
            onClick={() => void bootstrapStore.retryUserPrefs()}
            size="sm"
          >
            {bootstrapStore.userPrefs().refreshing ? "Retrying…" : "Try again"}
          </Button>
        </div>
      </Show>

      <Show when={notifications.supported}>
        <div class="settings-section">
          <div class="settings-row flex-between">
            <div class="settings-row-label">Desktop notifications</div>
            <Show
              fallback={
                <Show
                  fallback={
                    <RowAction
                      disabled={!prefsStore.preferencesReady()}
                      onClick={notifications.requestPermission}
                    >
                      Enable
                    </RowAction>
                  }
                  when={notifications.permission() === "denied"}
                >
                  <span class="settings-row-meta text-dim">Blocked in browser settings</span>
                </Show>
              }
              when={notifications.permission() === "granted"}
            >
              <Switch
                checked={notifications.enabled()}
                disabled={!prefsStore.preferencesReady()}
                onChange={notifications.setNotificationsEnabled}
              />
            </Show>
          </div>
          <InlineFeedback feedback={feedback.get("desktop-notifications")} />
          <Show when={notifications.permission() === "granted" && notifications.enabled()}>
            <div class="settings-row flex-between">
              <div class="settings-row-label">Sound</div>
              <Switch checked={notifications.sound()} onChange={notifications.setSound} />
            </div>
            <div class="settings-row flex-between">
              <div class="settings-row-label">Show message text</div>
              <Switch checked={notifications.showText()} onChange={notifications.setShowText} />
            </div>
          </Show>
        </div>
      </Show>

      <RulesSection />
    </>
  );
}
