import { isChannelId, isUserId } from "@slock/slack";

type RawFrecencyEntry = { count?: number; id?: string; visits?: number[] };
type EntityFrecency = { count: number; id: string; lastVisit: number };

function parse(raw: string | undefined): Record<string, RawFrecencyEntry> | null {
  try {
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function trimFrecency(prefs: {
  frecency?: string;
  frecency_ent_jumper?: string;
  frecency_jumper?: string;
}): string {
  const jumper =
    parse(prefs.frecency_ent_jumper) ?? parse(prefs.frecency_jumper) ?? parse(prefs.frecency) ?? {};
  const best: Record<string, EntityFrecency> = {};
  for (const { count = 0, id, visits } of Object.values(jumper)) {
    if (!(id && (isChannelId(id) || isUserId(id)))) continue;
    if (id in best && count <= (best[id]?.count ?? 0)) continue;
    best[id] = { count, id, lastVisit: visits?.length ? Math.max(...visits) : 0 };
  }
  return JSON.stringify(best);
}
