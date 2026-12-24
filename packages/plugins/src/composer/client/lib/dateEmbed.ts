import { formatSlackDateTokens } from "@slock/blockkit";
import { service } from "@slock/core/solid";
import { registerEmbed } from "@slock/ui/editor/prose";
import { type DateValue, dateValue } from "./embedValues";

const env = service("env");

function parseDate(value: unknown): DateValue | undefined {
  return dateValue(
    value && typeof value === "object" && "ts" in value
      ? { ...value, ts: Number(value.ts) }
      : value,
  );
}

registerEmbed("date", parseDate, (value: DateValue) => {
  const node = document.createElement("span");
  node.className = "bk-date";
  node.dataset.ts = String(value.ts);
  node.dataset.format = value.format;
  node.dataset.fallback = value.fallback;
  node.textContent = formatSlackDateTokens(value.format, value.ts, env.now(), value.fallback);
  return node;
});
