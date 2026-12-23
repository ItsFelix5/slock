import { richTextBlocksToPlainText } from "@slock/slack";
import type { Credentials } from "./auth";
import { callSlack } from "./slackClient";
import type { SavedListReply } from "./slackReplies";

const NO_TS = "0000000000.000000";

type SavedRef = { item_id?: string; item_type?: string; ts?: string };

export const savedKey = (itemId: string | undefined, ts = NO_TS) => `${itemId}:${ts}`;

export async function fetchSavedTexts(
  refs: SavedRef[],
  creds: Credentials | null,
): Promise<Map<string, string>> {
  const unique = new Map(
    refs.flatMap((ref) => (ref.item_id ? [[savedKey(ref.item_id, ref.ts), ref] as const] : [])),
  );
  const texts = new Map<string, string>();
  if (unique.size === 0) return texts;
  const data = await callSlack<SavedListReply>(
    "saved.get",
    {
      items: JSON.stringify(
        [...unique.values()].map((ref) => ({
          item_id: ref.item_id,
          item_detail: "",
          item_type: ref.item_type,
          ts: ref.ts ?? NO_TS,
        })),
      ),
    },
    creds,
  );
  if (!data.ok) return texts;
  for (const item of data.saved_items ?? []) {
    if (!(item.item_id && item.description)) continue;
    const text = richTextBlocksToPlainText(item.description, creds?.domain ?? null);
    if (text) texts.set(savedKey(item.item_id, item.ts ?? item.message_ts), text);
  }
  return texts;
}

export const completeSaved = (
  item: { id: string; ts?: string; type: "message" | "reminder" },
  creds: Credentials | null,
) =>
  callSlack(
    "saved.update",
    {
      date_due: "0",
      item_id: item.id,
      item_type: item.type,
      mark: "completed",
      todo_state: "completed",
      ...(item.ts ? { ts: item.ts } : {}),
    },
    creds,
  );
