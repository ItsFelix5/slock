import type { HttpHandler } from "@slock/core/http";

const SIGN_OUT = "/api/session/";

// The app serves one person on this machine. Anything reaching it under another name, or sent by
// another site, is turned away.
export function createGuard(port: () => number, onSignOut: () => Promise<unknown>): HttpHandler {
  return async (c, next) => {
    const home = `slock.localhost:${port()}`;
    const host = c.req.headers.get("host");
    const origin = c.req.headers.get("origin");
    if (host !== home) {
      const alias = host === `localhost:${port()}` || host === `127.0.0.1:${port()}`;
      return alias
        ? Response.redirect(`http://${home}${c.url.pathname}${c.url.search}`, 307)
        : new Response("wrong host", { status: 403 });
    }
    if (origin && origin !== `http://${home}`) return new Response("wrong origin", { status: 403 });
    if (c.req.method === "DELETE" && c.url.pathname.startsWith(SIGN_OUT)) await onSignOut();
    return next();
  };
}
