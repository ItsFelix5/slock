const byName = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

function sortKeys(_name: string, value: unknown): unknown {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return value;
  return Object.fromEntries(Object.entries(value).sort(([a], [b]) => byName(a, b)));
}

function isFlatRecord(value: object): boolean {
  if (Object.getPrototypeOf(value) !== Object.prototype) return false;
  for (const item of Object.values(value))
    if (typeof item === "object" && item !== null) return false;
  return true;
}

function flatKey(record: object): string {
  const parts: string[] = [];
  for (const name of Object.keys(record).sort(byName)) {
    const encoded = JSON.stringify(Reflect.get(record, name));
    if (encoded !== undefined) parts.push(`${JSON.stringify(name)}:${encoded}`);
  }
  return `{${parts.join(",")}}`;
}

export function stableKey(key: unknown): string {
  if (typeof key !== "object" || key === null) return JSON.stringify(key) ?? "undefined";
  if (isFlatRecord(key)) return flatKey(key);
  return JSON.stringify(key, sortKeys) ?? "undefined";
}
