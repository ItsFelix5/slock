import { afterEach, beforeEach, spyOn } from "bun:test";

type BotCall = { method: string; params: Record<string, string> };

export function fakeSlackBot(replies: Record<string, object>) {
  const calls: BotCall[] = [];
  let fetchSpy: ReturnType<typeof spyOn<typeof globalThis, "fetch">>;

  beforeEach(() => {
    calls.length = 0;
    fetchSpy = spyOn(globalThis, "fetch").mockImplementation(
      Object.assign(
        (input: RequestInfo | URL, init?: RequestInit) => {
          const method = new URL(String(input)).pathname.replace("/api/", "");
          calls.push({
            method,
            params: Object.fromEntries(new URLSearchParams(String(init?.body))),
          });
          return Promise.resolve(Response.json({ ok: true, ...replies[method] }));
        },
        { preconnect: () => {} },
      ),
    );
  });

  afterEach(() => fetchSpy.mockRestore());

  return {
    calls,
    sent: (method: string) => calls.filter((c) => c.method === method).map((c) => c.params),
  };
}
