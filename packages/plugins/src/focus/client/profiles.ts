import { isRecord } from "@slock/core";
import { isLevel, type Level } from "@slock/plugins/notification-groups/client/api";

export type Schedule = { days: number[]; end: string; start: string };

export type Profile = {
  distractions: string[];
  dnd: boolean;
  duration: number;
  id: string;
  name: string;
  overrides: Record<string, Level>;
  away: boolean;
  schedule?: Schedule;
  status?: { emoji: string; text: string };
};

export const DURATIONS = [
  { label: "30m", minutes: 30 },
  { label: "1h", minutes: 60 },
  { label: "2h", minutes: 120 },
  { label: "4h", minutes: 240 },
  { label: "8h", minutes: 480 },
  { label: "24h", minutes: 1440 },
];

export const DND_ID = "do-not-disturb";

export const DND_PROFILE: Profile = {
  away: false,
  distractions: [],
  dnd: true,
  duration: 60,
  id: DND_ID,
  name: "Do not disturb",
  overrides: {},
};

const timeOf = (value: string) => {
  const [hours = 0, minutes = 0] = value.split(":").map(Number);
  return hours * 60 + minutes;
};

function isSchedule(value: unknown): value is Schedule {
  return (
    isRecord(value) &&
    Array.isArray(value.days) &&
    value.days.every((day) => typeof day === "number") &&
    typeof value.start === "string" &&
    typeof value.end === "string"
  );
}

function isProfile(value: unknown): value is Profile {
  return (
    isRecord(value) &&
    typeof value.id === "string" &&
    typeof value.name === "string" &&
    typeof value.dnd === "boolean" &&
    typeof value.away === "boolean" &&
    typeof value.duration === "number" &&
    Array.isArray(value.distractions) &&
    isRecord(value.overrides) &&
    Object.values(value.overrides).every(isLevel) &&
    (value.schedule === undefined || isSchedule(value.schedule)) &&
    (value.status === undefined ||
      (isRecord(value.status) &&
        typeof value.status.text === "string" &&
        typeof value.status.emoji === "string"))
  );
}

export function parseProfiles(value: unknown): Profile[] | undefined {
  return Array.isArray(value) ? value.filter(isProfile) : undefined;
}

export function minutesLeft({ days, end, start }: Schedule, now: Date): number {
  const minute = now.getHours() * 60 + now.getMinutes();
  const from = timeOf(start);
  const to = timeOf(end);
  if (from === to) return 0;
  const overnight = from > to;
  const today = days.includes(now.getDay());
  const yesterday = days.includes((now.getDay() + 6) % 7);
  if (!overnight) return today && minute >= from && minute < to ? to - minute : 0;
  if (today && minute >= from) return 24 * 60 - minute + to;
  if (yesterday && minute < to) return to - minute;
  return 0;
}
