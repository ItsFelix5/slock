import { service } from "@slock/core/solid";
import { isWaiting } from "@slock/resource";
import { isSlackError } from "@slock/slack";
import type { ChannelId } from "@slock/types";
import { Button } from "@slock/ui";
import { createMemo, createSignal, Show } from "solid-js";
import { retention, savingRetention } from "../store";
import SettingsLoadError from "./SettingsLoadError";
import "@slock/plugins/channel-details/client/api/ChannelDetails.css";
import "@slock/plugins/settings/client/api/SettingsForm.css";
import "./ChannelRetention.css";

const feedback = service("feedback");

const DEFAULT_RETENTION_DAYS = 90;

type Choice = "" | "default" | "delete";

function asChoice(value: string): Choice {
  return value === "default" || value === "delete" ? value : "";
}

export default function ChannelRetention(props: { channelId: ChannelId }) {
  const policy = retention.state(() => props.channelId);
  const forbidden = () => {
    const { error } = policy();
    return isSlackError(error) && error.code === "no_perms";
  };

  const saved = createMemo(() => {
    const days = policy().data;
    if (days === undefined) return null;
    return days === null
      ? { choice: "default" as const, days: DEFAULT_RETENTION_DAYS }
      : { choice: "delete" as const, days };
  });
  const [choice, setChoice] = createSignal<Choice>(() => saved()?.choice ?? "");
  const [days, setDays] = createSignal(() => saved()?.days ?? DEFAULT_RETENTION_DAYS);

  const saving = () => savingRetention.pending(props.channelId);
  const daysValid = () => Number.isInteger(days()) && days() >= 1;
  const dirty = createMemo(() => {
    const current = choice();
    const was = saved();
    if (!(current && was)) return false;
    if (current === "delete" && !daysValid()) return false;
    return current !== was.choice || (current === "delete" && days() !== was.days);
  });

  const discard = () => {
    const was = saved();
    if (!was) return;
    setChoice(was.choice);
    setDays(was.days);
  };

  const save = async () => {
    const current = choice();
    if (saving() || !current) return;
    const { channelId } = props;
    const ok = await savingRetention.run({
      channelId,
      days: current === "delete" ? days() : null,
    });
    if (ok) feedback.flash(channelId, "Retention updated.");
  };

  return (
    <Show when={!forbidden()}>
      <div class="settings-section">
        <div class="settings-section-title">Message retention</div>
        <Show when={policy().error}>
          <SettingsLoadError
            error={policy().error}
            message="Retention policy couldn't be loaded."
            onRetry={() => void retention.refresh(props.channelId).catch(() => {})}
          />
        </Show>
        <div class="settings-row flex-between">
          <label class="settings-row-label" for="channel-retention-policy">
            Keep messages
          </label>
          <div class="channel-details-retention-row flex-align-center">
            <select
              class="text-field select-field channel-details-setting-select"
              disabled={!saved() || saving()}
              id="channel-retention-policy"
              onChange={(event) => setChoice(asChoice(event.currentTarget.value))}
              value={choice()}
            >
              <option disabled value="">
                {isWaiting(policy()) ? "Loading…" : "Choose a policy…"}
              </option>
              <option value="default">Workspace default</option>
              <option value="delete">Delete after…</option>
            </select>
            <Show when={choice() === "delete"}>
              <input
                class="text-field channel-details-retention-input"
                data-commit-on-enter
                disabled={saving()}
                min="1"
                onInput={(event) => setDays(Math.trunc(Number(event.currentTarget.value)))}
                type="number"
                value={Number.isNaN(days()) ? "" : days()}
              />
              <span class="channel-details-meta">days</span>
            </Show>
          </div>
        </div>
        <Show when={choice() === "delete" && !daysValid()}>
          <p class="channel-details-meta channel-details-retention-invalid">
            Enter a whole number of days, 1 or greater.
          </p>
        </Show>
      </div>
      <Show when={dirty()}>
        <div class="channel-details-save-bar channel-retention-save-bar flex-align-center">
          <span class="channel-details-save-hint text-dim">Unsaved changes</span>
          <Button disabled={saving()} onClick={discard} size="sm">
            Discard
          </Button>
          <Button disabled={saving()} onClick={save} size="sm" variant="primary">
            {saving() ? "Saving…" : "Save"}
          </Button>
        </div>
      </Show>
    </Show>
  );
}
