import { service } from "@slock/core/solid";
import { TAG_FILTERS } from "@slock/plugins/activity/client/api";
import { channelDisplayName } from "@slock/plugins/channels/client/api";
import { isChannelId, isUserId } from "@slock/slack";
import { isNotificationKind } from "../classify";
import type { Action, Condition, Field } from "../rules/rule";

const channels = service("channels");
const users = service("users");

export const FIELD_LABELS: Record<Field, string> = {
  channel: "Channel",
  kind: "Type",
  sender: "Sender",
  text: "Message",
};

export const ACTION_LABELS: Record<Action, string> = {
  hide: "Hide",
  mute: "Mute",
  notify: "Notify",
  silence: "Silence",
};

export const KIND_OPTIONS = TAG_FILTERS.flatMap(({ key, label }) =>
  isNotificationKind(key) ? [{ key, label }] : [],
);

const VERBS: Record<Field, [string, string]> = {
  channel: ["is", "is not"],
  kind: ["is", "is not"],
  sender: ["is", "is not"],
  text: ["contains", "doesn't contain"],
};

export const verbs = (field: Field) => VERBS[field];

export function valueLabel({ field, value }: Pick<Condition, "field" | "value">): string {
  if (field === "channel" && isChannelId(value))
    return channelDisplayName(channels.channelById(value), value);
  if (field === "sender" && isUserId(value)) return users.userById(value)?.name ?? value;
  if (field === "kind") return KIND_OPTIONS.find((option) => option.key === value)?.label ?? value;
  return `"${value}"`;
}

function describe(condition: Condition): string {
  const options = [condition.matchCase && "case", condition.wholeWord && "whole word"].filter(
    Boolean,
  );
  const [is, isNot] = verbs(condition.field);
  const suffix = options.length ? ` (${options.join(", ")})` : "";
  return `${FIELD_LABELS[condition.field]} ${condition.not ? isNot : is} ${valueLabel(condition)}${suffix}`;
}

export const describeRule = (when: Condition[]) => when.map(describe).join(" and ");
