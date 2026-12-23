let is24Hour = () => true;

export function setClockSource(read: () => boolean) {
  is24Hour = read;
}

export const clockOptions = () =>
  is24Hour()
    ? ({ hour: "2-digit", hourCycle: "h23", minute: "2-digit" } as const)
    : ({ hour: "numeric", hourCycle: "h12", minute: "2-digit" } as const);

const pad = (value: number) => String(value).padStart(2, "0");

export function formatTimeFromMs(ms: number, seconds = false) {
  const date = new Date(ms);
  if (Number.isNaN(date.getTime())) return "Invalid Date";
  const hours = date.getHours();
  const rest = `${pad(date.getMinutes())}${seconds ? `:${pad(date.getSeconds())}` : ""}`;
  if (is24Hour()) return `${pad(hours)}:${rest}`;
  return `${hours % 12 || 12}:${rest} ${hours < 12 ? "AM" : "PM"}`;
}

export function formatTime(ts: string) {
  return formatTimeFromMs(parseFloat(ts) * 1000);
}

function perTimezone<T>(create: () => T): (atMs: number) => T {
  const byOffset = new Map<number, T>();
  return (atMs) => {
    const offset = new Date(atMs).getTimezoneOffset();
    let value = byOffset.get(offset);
    if (!value) {
      value = create();
      byOffset.set(offset, value);
    }
    return value;
  };
}

const dayFormat = perTimezone(
  () => new Intl.DateTimeFormat(undefined, { day: "numeric", month: "long", weekday: "long" }),
);
const dayWithYearFormat = perTimezone(
  () =>
    new Intl.DateTimeFormat(undefined, {
      day: "numeric",
      month: "long",
      weekday: "long",
      year: "numeric",
    }),
);

const monthDayFormat = perTimezone(
  () => new Intl.DateTimeFormat([], { day: "numeric", month: "short" }),
);

export const formatMonthDayFromMs = (ms: number) => monthDayFormat(ms).format(ms);

const monthDayYearFormat = perTimezone(
  () => new Intl.DateTimeFormat([], { day: "numeric", month: "short", year: "numeric" }),
);

const sameDay = (a: Date, b: Date) =>
  a.getFullYear() === b.getFullYear() &&
  a.getMonth() === b.getMonth() &&
  a.getDate() === b.getDate();

export function formatShortWhenFromMs(ms: number, now: number) {
  const date = new Date(ms);
  const today = new Date(now);
  if (sameDay(date, today)) return formatTimeFromMs(ms);
  const format = date.getFullYear() === today.getFullYear() ? monthDayFormat : monthDayYearFormat;
  return format(ms).format(date);
}

export function formatDayFromMs(ms: number, now: number) {
  const date = new Date(ms);
  if (Number.isNaN(date.getTime())) return "Invalid Date";
  const today = new Date(now);
  if (sameDay(date, today)) return "Today";
  const yesterday = new Date(now);
  yesterday.setDate(today.getDate() - 1);
  if (sameDay(date, yesterday)) return "Yesterday";
  const format = date.getFullYear() === today.getFullYear() ? dayFormat : dayWithYearFormat;
  return format(ms).format(date);
}

export function formatDay(ts: string, now: number) {
  return formatDayFromMs(parseFloat(ts) * 1000, now);
}

export const formatDayTime = (ts: string, now: number) =>
  `${formatDay(ts, now)} at ${formatTime(ts)}`;
