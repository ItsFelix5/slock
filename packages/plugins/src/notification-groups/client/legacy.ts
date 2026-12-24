import { isRecord } from "@slock/core";
import { isChannelId, isUserId } from "@slock/slack";
import type { CustomGroup, Member } from "../protocol/groups";
import { isLevel } from "../protocol/levels";

function membersOf(condition: unknown): Member[] {
  if (!isRecord(condition) || condition.not || typeof condition.value !== "string") return [];
  const { field, value } = condition;
  if (field === "sender" && isUserId(value)) return [{ id: value, type: "user" }];
  if (field === "channel" && isChannelId(value)) return [{ id: value, type: "channel" }];
  return [];
}

export function groupsFromRules(rules: unknown[]): CustomGroup[] {
  return rules.flatMap((rule) => {
    if (!(isRecord(rule) && typeof rule.id === "string" && Array.isArray(rule.when))) return [];
    const [only, ...rest] = rule.when;
    const members = rest.length ? [] : membersOf(only);
    const level = rule.action;
    if (!(members.length && isLevel(level))) return [];
    const name = members[0]?.type === "user" ? "Person rule" : "Channel rule";
    return [{ id: rule.id, level, members, name }];
  });
}
