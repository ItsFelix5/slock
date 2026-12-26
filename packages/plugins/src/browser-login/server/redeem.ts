import { type Env, isRecord } from "@slock/core";
import { type Credentials, parseCredentials } from "@slock/plugins/slack/server/api/auth";
import { type MagicLogin, parseMagicLogin } from "../protocol/link";

// Slack only trades these links with its own desktop app.
const AGENT =
  "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Slack/4.48.102 Chrome/144.0.0.0 Electron/40.8.2 Safari/537.36";
const CONFIG = "JSON.stringify(";
const TRAILING_CALLS = /\)+$/;

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

// The web client's boot page carries the signed in workspaces as a JSON literal.
export function teamsOf(page: string): Record<string, unknown> | null {
  const found = page.indexOf(CONFIG);
  if (found < 0) return null;
  const from = found + CONFIG.length;
  for (let end = page.indexOf(");", from); end > 0; end = page.indexOf(");", end + 1)) {
    // The page may close an outer call right after the config.
    const config = parseJson(page.slice(from, end).replace(TRAILING_CALLS, ""));
    if (isRecord(config)) return isRecord(config.teams) ? config.teams : null;
  }
  return null;
}

// In a Grid organisation the organisation's own address and token serve all its workspaces.
export function credentialsFor(
  teams: Record<string, unknown>,
  id: string,
  slackSession: string,
): Credentials {
  const team = teams[id];
  if (!isRecord(team)) throw new Error("Slack did not list that workspace. Try again");
  const enterprise = typeof team.enterprise_id === "string" ? team.enterprise_id : "";
  const organisation = teams[enterprise];
  const [ownerId, owner] = isRecord(organisation) ? [enterprise, organisation] : [id, team];
  const url = typeof owner.url === "string" ? URL.parse(owner.url) : null;
  const parsed = parseCredentials({
    domain: url?.hostname,
    route: `${ownerId}:${ownerId}`,
    slackSession,
    token: team.enterprise_api_token || owner.token,
  });
  if (!parsed.ok) throw new Error("Slack did not return a session. Try again");
  return parsed.credentials;
}

async function sessionCookie(env: Env, { team, token }: MagicLogin): Promise<string> {
  const magic = encodeURIComponent(`z-app-${team}-${token}`);
  const response = await env.fetch(
    `https://app.slack.com/api/auth.loginMagicBulk?magic_tokens=${magic}&ssb=1`,
    { headers: { "user-agent": AGENT }, method: "POST" },
  );
  const cookie = response.headers
    .getSetCookie()
    .map((line) => line.split(";")[0] ?? "")
    .find((pair) => pair.startsWith("d="));
  if (!cookie) throw new Error("Slack did not accept that link. It works once, so sign in again");
  return cookie.slice("d=".length);
}

export async function redeem(env: Env, link: string): Promise<Credentials> {
  const login = parseMagicLogin(link);
  if (!login) throw new Error("That is not a Slack sign-in link");
  const slackSession = await sessionCookie(env, login);
  const page = await env.fetch(
    "https://app.slack.com/auth?app=client&return_to=%2Fclient&teams=&iframe=1",
    { headers: { cookie: `d=${slackSession}`, "user-agent": AGENT } },
  );
  const teams = teamsOf(await page.text());
  if (!teams) throw new Error("Slack did not return a session. Try again");
  return credentialsFor(teams, login.team, slackSession);
}
