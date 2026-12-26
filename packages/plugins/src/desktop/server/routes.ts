import { isRecord } from "@slock/core";
import type { HttpHandler } from "@slock/core/http";
import type { DesktopState } from "@slock/plugins/desktop-window/contract";
import { errorResponse, okResponse } from "@slock/plugins/slack/server/api/jsonResponse";
import { route, routes } from "@slock/plugins/slack/server/api/router";
import { LINK_RE, parseSnapshot, VIEW_RE } from "../protocol/wire";
import type { SessionStore } from "./session";

export function desktopRoutes(deps: {
  autostart: { enabled(): Promise<boolean>; set(on: boolean): Promise<unknown> };
  session: SessionStore;
  // The page has its handlers in place once it reports in.
  pageReady: () => void;
  // Another start of the app, handing over what it was asked to do.
  asked: (url: string | undefined) => void;
  state: () => { tray: boolean; window: boolean };
  build: number;
  // A different build has started and is taking over.
  replaced: () => void;
  viewed: (path: string) => void;
}): HttpHandler {
  const settings = async () =>
    Response.json({
      background: deps.session.staysSignedIn() && (await deps.autostart.enabled()),
      build: deps.build,
    } satisfies DesktopState);

  return routes([
    route("POST", "desktop/open", async (ctx) => {
      const ask = await ctx.body.json<unknown>();
      if (!isRecord(ask)) return errorResponse("invalid_request", 400);
      if (typeof ask.build === "number" && ask.build !== deps.build) {
        deps.replaced();
        return Response.json({ app: "slock", replaced: true });
      }
      const url = typeof ask.url === "string" && LINK_RE.test(ask.url) ? ask.url : undefined;
      // Read before acting, so it tells whether there is a window to bring forward.
      const state = deps.state();
      if (ask.open === true) deps.asked(url);
      return Response.json({ app: "slock", ...state });
    }),
    route("GET", "desktop", settings),
    route("POST", "desktop/view", async (ctx) => {
      const view = await ctx.body.json<unknown>();
      if (isRecord(view) && typeof view.path === "string" && VIEW_RE.test(view.path))
        deps.viewed(view.path);
      return okResponse();
    }),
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
        if (typeof change.background === "boolean") {
          // The keyring first: without it, starting at login would have nothing to do.
          await deps.session.setStaySignedIn(change.background);
          await deps.autostart.set(change.background);
        }
      } catch (error) {
        console.error("could not change a desktop setting", error);
        return errorResponse(error instanceof Error ? error.message : "failed", 500);
      }
      return settings();
    }),
  ]);
}
