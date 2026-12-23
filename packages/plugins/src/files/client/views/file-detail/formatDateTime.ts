import { clockOptions } from "@slock/core";

export function formatDateTime(value: number | string | undefined): string {
  const seconds = typeof value === "string" ? Number.parseFloat(value) : value;
  if (!seconds) return "";
  return new Date(seconds * 1000).toLocaleString(undefined, {
    ...clockOptions(),
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}
