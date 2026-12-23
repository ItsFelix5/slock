export function addBounded<T>(set: Set<T>, value: T, max: number): void {
  set.add(value);
  const oldest = set.values().next();
  if (set.size > max && !oldest.done) set.delete(oldest.value);
}

export function setBounded<K, V>(map: Map<K, V>, key: K, value: V, max: number): void {
  map.delete(key);
  map.set(key, value);
  const oldest = map.keys().next();
  if (map.size > max && !oldest.done) map.delete(oldest.value);
}
