import { isRecord } from "./guards";

const MAX_KEYS = 12;
const logged = new Set<string>();

function describeShape(sample: unknown): string {
  if (Array.isArray(sample)) return `array(${sample.length})`;
  if (!isRecord(sample)) return sample === null ? "null" : typeof sample;
  const keys = Object.keys(sample);
  const shown = keys.slice(0, MAX_KEYS).join(", ");
  return `{ ${shown}${keys.length > MAX_KEYS ? ", ..." : ""} }`;
}

export function logUnknown(kind: string, value: unknown, sample?: unknown) {
  const name = String(isRecord(value) ? value.type : value);
  const key = `unknown ${kind}: ${name}`;
  if (logged.has(key)) return;
  logged.add(key);
  console.warn(sample === undefined ? key : `${key} ${describeShape(sample)}`);
}
