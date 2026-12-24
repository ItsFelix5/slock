import type { Credentials } from "@slock/plugins/slack/server/api/auth";
import { callSlack, type SlackReply } from "@slock/plugins/slack/server/api/slackClient";
import type { UserId } from "@slock/types";

type RawApp = {
  id: string;
  name: string;
  icons?: Record<string, string>;
  is_app_directory_approved?: boolean;
  is_certified?: boolean;
};

const MAX_PAGES = 3;

type Page = { apps: RawApp[]; response_metadata?: { next_cursor?: string } };

type InstalledApp = { id: string; name: string; icon?: string; official: boolean };

function toInstalledApp(app: RawApp): InstalledApp {
  return {
    icon: app.icons?.image_48 ?? Object.values(app.icons ?? {})[0],
    id: app.id,
    name: app.name,
    official: !!(app.is_app_directory_approved || app.is_certified),
  };
}

export async function listInstalledApps(
  userId: UserId,
  creds: Credentials | null,
): Promise<SlackReply<{ apps: InstalledApp[]; truncated: boolean }>> {
  const apps = new Map<string, InstalledApp>();
  const seen = new Set<string>();
  let cursor = "";
  for (let pages = 0; pages < MAX_PAGES; pages++) {
    const page = await callSlack<Page>(
      "admin.apps.installed.list",
      { legacy_integrations: "false", limit: "100", user_id: userId, ...(cursor && { cursor }) },
      creds,
    );
    if (!page.ok) return page;
    for (const app of page.apps) apps.set(app.id, toInstalledApp(app));
    cursor = page.response_metadata?.next_cursor ?? "";
    if (seen.has(cursor)) return { error: "repeated_cursor", ok: false };
    seen.add(cursor);
    if (!cursor) break;
  }
  return { apps: [...apps.values()], ok: true, truncated: !!cursor };
}
