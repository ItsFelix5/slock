import { isRecord } from "@slock/core";
import type { HttpHandler } from "@slock/core/http";
import { errorResponse, okResponse } from "@slock/plugins/slack/server/api/jsonResponse";
import { route, routes } from "@slock/plugins/slack/server/api/router";
import { type DesktopSettings, LINK_RE, parseSnapshot } from "../protocol/wire";
import type { SessionStore } from "./session";

export function desktopRoutes(deps: {
  autostart: { enabled(): Promise<boolean>; set(on: boolean): Promise<unknown> };
  session: SessionStore;
  // The page has its handlers in place once it reports in.
  pageReady: () => void;
  // Another start of the app, handing over what it was asked to do.
  asked: (url: string | undefined) => void;
  state: () => { tray: boolean; window: boolean };
}): HttpHandler {
  const settings = async () =>
    Response.json({
      autostart: await deps.autostart.enabled(),
      staySignedIn: deps.session.staysSignedIn(),
    } satisfies DesktopSettings);

  return routes([
    route("POST", "desktop/open", async (ctx) => {
      const ask = await ctx.body.json<unknown>();
      if (!isRecord(ask)) return errorResponse("invalid_request", 400);
      const url = typeof ask.url === "string" && LINK_RE.test(ask.url) ? ask.url : undefined;
      // Read before acting, so it tells whether there is a window to bring forward.
      const state = deps.state();
      if (ask.open === true) deps.asked(url);
      return Response.json({ app: "slock", ...state });
    }),
    route("GET", "desktop", settings),
    route("POST", "desktop/snapshot", async (ctx) => {
      const snapshot = parseSnapshot(await ctx.body.json());
      if (!(ctx.creds && snapshot)) return errorResponse("invalid_snapshot", 400);
      try {
        await deps.session.update({ creds: ctx.creds, snapshot });
      } catch (error) {
        console.error("could not update the keyring", error);
      }
      deps.pageReady();
      return okResponse();
    }),
    route("PUT", "desktop/settings", async (ctx) => {
      const change = await ctx.body.json<unknown>();
      if (!(ctx.creds && isRecord(change))) return errorResponse("invalid_settings", 400);
      try {
        if (typeof change.autostart === "boolean") await deps.autostart.set(change.autostart);
        if (typeof change.staySignedIn === "boolean")
          await deps.session.setStaySignedIn(change.staySignedIn);
      } catch (error) {
        console.error("could not change a desktop setting", error);
        return errorResponse(error instanceof Error ? error.message : "failed", 500);
      }
      return settings();
    }),
  ]);
}
