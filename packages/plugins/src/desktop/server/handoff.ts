import { isRecord } from "@slock/core";

export type Ask = { open: boolean; url: string | undefined; build: number };

export type Found =
  // It does what this start was asked to.
  | { kind: "running"; window: boolean }
  // An older or newer build of the app, now quitting in favour of this one.
  | { kind: "replaced" }
  // Some other program answers on the port.
  | { kind: "taken" };

// Is something on the port already? Nothing there means this process takes it.
export async function handOff(
  request: (input: string, init: RequestInit) => Promise<Response>,
  port: number,
  ask: Ask,
): Promise<Found | undefined> {
  let response: Response;
  try {
    response = await request(`http://127.0.0.1:${port}/api/desktop/open`, {
      body: JSON.stringify(ask),
      // The running app only answers to its own name.
      headers: { "content-type": "application/json", host: `slock.localhost:${port}` },
      method: "POST",
      redirect: "manual",
      signal: AbortSignal.timeout(2000),
    });
  } catch (error) {
    // Something that accepts and never answers holds the port just the same.
    return error instanceof Error && error.name === "TimeoutError" ? { kind: "taken" } : undefined;
  }
  const reply: unknown = await response.json().catch(() => null);
  if (!(isRecord(reply) && reply.app === "slock")) return { kind: "taken" };
  return reply.replaced === true
    ? { kind: "replaced" }
    : { kind: "running", window: reply.window === true };
}
