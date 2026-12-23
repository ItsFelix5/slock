import { service } from "@slock/core/solid";
import { isAuthError, slackErrorOf } from "@slock/slack";
import { forceReauth, isConfigured } from "@slock/slack/client";
import type { BootstrapPayload } from "@slock/types";

const env = service("env");

export async function fetchInitialData(signal?: AbortSignal): Promise<BootstrapPayload> {
  const response = await env.fetch("/api/bootstrap", { signal });
  if (!response.ok) {
    throw slackErrorOf({
      fallback: `Bootstrap failed (${response.status})`,
      retryAfter: response.headers.get("retry-after") ?? undefined,
      status: response.status,
    });
  }
  const data: BootstrapPayload = await response.json();
  if (isConfigured() && Object.values(data.error ?? {}).some(isAuthError)) {
    return forceReauth();
  }
  return data;
}
