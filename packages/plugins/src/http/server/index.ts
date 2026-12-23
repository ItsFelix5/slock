import type { Setup } from "@slock/core";
import { errorMessage } from "@slock/core";
import type { HttpContext } from "@slock/core/http";
import { UPGRADED } from "@slock/core/http";
import { compressResponse } from "./api/compression";
import { type CspDirectives, needsCsp } from "./api/csp";

const BASE_CSP: CspDirectives = {
  "base-uri": ["'none'"],
  "connect-src": ["'self'"],
  "default-src": ["'none'"],
  "font-src": ["'self'", "data:"],
  "form-action": ["'self'"],
  "frame-ancestors": ["'self'"],
  "frame-src": ["'self'"],
  "img-src": ["'self'", "data:", "blob:", "https://slack-imgs.com"],
  "manifest-src": ["'self'"],
  "media-src": ["'self'", "https://slack-imgs.com"],
  "object-src": ["'none'"],
  "script-src": ["'self'"],
  "style-src": ["'self'"],
  "style-src-attr": ["'unsafe-inline'"],
};

function policy(contributions: (CspDirectives | (() => CspDirectives))[]): string {
  const merged = new Map(Object.entries(BASE_CSP).map(([name, values]) => [name, [...values]]));
  for (const contribution of contributions) {
    const directives = typeof contribution === "function" ? contribution() : contribution;
    for (const [name, values] of Object.entries(directives)) {
      merged.set(name, [...new Set([...(merged.get(name) ?? []), ...values])]);
    }
  }
  return [...merged].map(([name, values]) => `${name} ${values.join(" ")}`).join("; ");
}

function isCrossOrigin(c: HttpContext): boolean {
  const origin = c.req.headers.get("origin");
  const changesState = !["GET", "HEAD"].includes(c.req.method) || c.url.pathname === "/ws";
  return changesState && origin !== null && new URL(origin).host !== c.url.host;
}

const setup: Setup = (ctx) => {
  const contributions = ctx.use("http.csp");
  ctx.add(
    "http",
    (c, next) => (isCrossOrigin(c) ? new Response("forbidden", { status: 403 }) : next()),
    { order: 950 },
  );
  ctx.add(
    "http",
    async (c, next) => {
      try {
        const res = (await next()) ?? new Response("not found", { status: 404 });
        if (res === UPGRADED) return res;
        if (needsCsp(res)) res.headers.append("content-security-policy", policy(contributions()));
        res.headers.set("x-content-type-options", "nosniff");
        return await compressResponse(res, c.req.headers.get("accept-encoding"));
      } catch (error) {
        return Response.json(
          { error: errorMessage(error, "Server request failed") },
          { status: 500 },
        );
      }
    },
    { order: 1000 },
  );
};

export default setup;
