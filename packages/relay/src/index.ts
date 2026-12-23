import { timingSafeEqual } from "node:crypto";
import { type Action, perform, type Reserve, reserve, uploadOwner } from "./actions";
import { hasWorkspace } from "./slack";
import { heldUploads, holdUploads } from "./uploads";

const PORT = Number(Bun.env.SLOCK_RELAY_PORT) || 5176;
const MAX_AGE_SECONDS = 300;
const UPLOADS_PATH = "/uploads/";
const signingSecret = Bun.env.SLACK_SIGNING_SECRET;
if (!signingSecret) throw new Error("SLACK_SIGNING_SECRET is required");

function isFromSlack(req: Request, raw: string) {
  const timestamp = req.headers.get("x-slack-request-timestamp") ?? "";
  if (Math.abs(Date.now() / 1000 - Number(timestamp)) > MAX_AGE_SECONDS) return false;
  const expected = Buffer.from(
    `v0=${new Bun.CryptoHasher("sha256", signingSecret).update(`v0:${timestamp}:${raw}`).digest("hex")}`,
  );
  const actual = Buffer.from(req.headers.get("x-slack-signature") ?? "");
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

function parseAction(text: string): Action | Reserve | null {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

async function runAndReport(form: URLSearchParams, action: Action | null) {
  const team = form.get("team_id") ?? "";
  const error =
    action && hasWorkspace(team)
      ? await perform(team, form.get("channel_id") ?? "", form.get("user_id") ?? "", action)
      : "invalid_command";
  if (!error) return;
  await fetch(form.get("response_url") ?? "", {
    body: JSON.stringify({ response_type: "ephemeral", text: `Relay failed: ${error}` }),
    method: "POST",
  });
}

function dispatch(form: URLSearchParams) {
  const action = parseAction(form.get("text") ?? "");
  const team = form.get("team_id") ?? "";
  if (action?.action !== "reserve" || !hasWorkspace(team)) {
    runAndReport(form, action?.action === "reserve" ? null : action).catch(console.error);
    return;
  }
  const userId = form.get("user_id") ?? "";
  const uploads = reserve(team, form.get("channel_id") ?? "", userId, action.files).catch(
    () => "invalid_command",
  );
  holdUploads(action.uploadId, uploadOwner(team, userId), uploads);
}

async function reportUploads(id: string) {
  const uploads = (await heldUploads(id)) ?? "upload_expired";
  if (typeof uploads === "string") return Response.json({ error: uploads }, { status: 502 });
  return Response.json({
    files: uploads.map(({ upload_url }) => ({ upload_url })),
    uploadId: id,
  });
}

async function handle(req: Request): Promise<Response> {
  const { pathname } = new URL(req.url);
  if (req.method === "GET" && pathname.startsWith(UPLOADS_PATH)) {
    return reportUploads(pathname.slice(UPLOADS_PATH.length));
  }
  if (pathname !== "/slack/command" || req.method !== "POST") {
    return new Response(null, { status: 404 });
  }
  const raw = await req.text();
  if (!isFromSlack(req, raw)) return new Response(null, { status: 401 });
  dispatch(new URLSearchParams(raw));
  return new Response();
}

Bun.serve({ fetch: handle, hostname: "0.0.0.0", port: PORT });

console.log(`relay: http://localhost:${PORT}`);
