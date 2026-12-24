import { isRecord } from "@slock/core";
import { service } from "@slock/core/solid";
import type { Services } from "@slock/core/types";
import { createLocalPref } from "@slock/plugins/slack/client/api/localPref";
import { createEffect, createMemo } from "solid-js";
import { DND_PROFILE, minutesLeft, type Profile, parseProfiles } from "./profiles";

type Previous = { emoji: string; text: string };
type Active = { id: string; previous?: Previous; until: number };

const env = service("env");
const SCHEDULE_CHECK_MS = 30_000;

function parseActive(value: unknown): Active | null | undefined {
  if (value === null) return null;
  if (!(isRecord(value) && typeof value.id === "string" && typeof value.until === "number")) return;
  return {
    id: value.id,
    previous: isRecord(value.previous)
      ? { emoji: String(value.previous.emoji), text: String(value.previous.text) }
      : undefined,
    until: value.until,
  };
}

export function createFocus(deps: {
  distractions: () => { id: string; label: string }[];
  prefs: Services["prefs"];
  overrideLevels: (overrides: Profile["overrides"], until?: number) => void;
  users: Services["users"];
}) {
  const [saved, setSaved] = createLocalPref<Profile[]>("focus-profiles", [], parseProfiles);
  const [active, setActive] = createLocalPref<Active | null>("focus-active", null, parseActive);
  const profiles = createMemo(() => [DND_PROFILE, ...saved()]);
  const profile = createMemo(() => profiles().find((candidate) => candidate.id === active()?.id));

  createEffect(
    () => ({ overrides: profile()?.overrides ?? {}, until: active()?.until }),
    ({ overrides, until }) => {
      deps.overrideLevels(overrides, until);
    },
  );

  function finish(current: Active, next?: Profile, expired = false) {
    const used = profiles().find((candidate) => candidate.id === current.id);
    setActive(null);
    if (!used) return;
    if (used.dnd && !expired && !next?.dnd) deps.prefs.endDnd();
    if (used.status && current.previous && !next?.status)
      void deps.users.updateMyStatus(current.previous.text, current.previous.emoji, 0);
    if (used.away && !next?.away) void deps.users.updateMyPresence("auto");
  }

  function deactivate() {
    const current = active();
    if (current) finish(current);
    else if (deps.prefs.isDndActive()) deps.prefs.endDnd();
  }

  function activate(id: string, minutes?: number) {
    const next = profiles().find((candidate) => candidate.id === id);
    if (!next) return;
    const length = minutes ?? next.duration;
    const until = env.now() + length * 60_000;
    const current = active();
    const me = deps.users.currentUser();
    const previous =
      current?.previous ??
      (next.status ? { emoji: me?.statusEmoji ?? "", text: me?.statusText ?? "" } : undefined);
    if (current) finish(current, next);
    if (next.dnd) void deps.prefs.snoozeDnd(length);
    if (next.status)
      void deps.users.updateMyStatus(next.status.text, next.status.emoji, Math.floor(until / 1000));
    if (next.away) void deps.users.updateMyPresence("away");
    setActive({ id, previous, until });
  }

  createEffect(active, (current) => {
    if (!current) return;
    const remaining = current.until - env.now();
    if (remaining <= 0) return finish(current, undefined, true);
    const timer = env.setTimeout(() => finish(current, undefined, true), remaining);
    return () => env.clearTimeout(timer);
  });

  const started = new Set<string>();
  const checkSchedules = () => {
    if (active()) return;
    const now = new Date(env.now());
    for (const candidate of saved()) {
      const left = candidate.schedule ? minutesLeft(candidate.schedule, now) : 0;
      const key = `${candidate.id}:${Math.floor((env.now() + left * 60_000) / 60_000)}`;
      if (!left || started.has(key)) continue;
      started.add(key);
      return activate(candidate.id, left);
    }
  };
  createEffect(saved, () => {
    checkSchedules();
    const timer = env.setInterval(checkSchedules, SCHEDULE_CHECK_MS);
    return () => env.clearInterval(timer);
  });

  return {
    activate,
    distractions: deps.distractions,
    active,
    deactivate,
    has: (distraction: string) => !!profile()?.distractions.includes(distraction),
    isActive: () => !!active() || deps.prefs.isDndActive(),
    profile,
    profiles,
    removeProfile: (id: string) => setSaved(saved().filter((other) => other.id !== id)),
    saveProfile: (next: Profile) =>
      setSaved(
        saved().some((other) => other.id === next.id)
          ? saved().map((other) => (other.id === next.id ? next : other))
          : [...saved(), next],
      ),
    savedProfiles: saved,
  };
}
