import { isRecord } from "@slock/core";

export type Ask = { open: boolean; url: string | undefined };

type Running = { window: boolean };

// Is the app already running here? If so it takes over what this start was asked to do.
export async function handOff(
  request: (input: string, init: RequestInit) => Promise<Response>,
  port: number,
  ask: Ask,
): Promise<Running | undefined> {
  const reply: unknown = await request(`http://127.0.0.1:${port}/api/desktop/open`, {
    body: JSON.stringify(ask),
    // The running app only answers to its own name.
    headers: { "content-type": "application/json", host: `slock.localhost:${port}` },
    method: "POST",
    redirect: "manual",
    signal: AbortSignal.timeout(2000),
  })
    .then((response) => response.json())
    // Nothing there, or something that is not us: carry on and try to take the port.
    .catch(() => null);
  return isRecord(reply) && reply.app === "slock" ? { window: reply.window === true } : undefined;
}
