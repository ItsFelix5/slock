import type { WorkerScope } from "../../../../packages/plugins/src/app-cache/protocol/worker";

export const ORIGIN = "https://slock.test";

type Listener = (event: {
  request: Request;
  respondWith(response: Promise<Response>): void;
  waitUntil(work: Promise<unknown>): void;
}) => void;

export function html(...assets: string[]): Response {
  const tags = assets.map((url) => `<script src="${url}"></script>`).join("");
  return new Response(tags, { headers: { "content-type": "text/html" } });
}

export function fakeWorkerScope() {
  const stores = new Map<string, Map<string, Response>>();
  const listeners = new Map<string, Listener>();
  const fetched: string[] = [];
  const network = {
    respond: (_path: string): Response | Promise<Response> => html(),
    updates: 0,
    unregistered: false,
  };
  const reloaded: string[] = [];
  const pages = [`${ORIGIN}/C1`];
  const pathOf = (url: string) => new URL(url, ORIGIN).pathname;

  const open = (name: string) => {
    const store = stores.get(name) ?? new Map<string, Response>();
    stores.set(name, store);
    return {
      addAll: (urls: string[]) => {
        for (const url of urls) store.set(url, new Response(url));
        return Promise.resolve();
      },
      match: (path: string) => Promise.resolve(store.get(path)?.clone()),
      put: async (path: string, response: ReturnType<Response["clone"]>) => {
        const body = await response.text();
        store.delete(path);
        store.set(path, new Response(body, { headers: { "content-type": "text/html" } }));
      },
      keys: () => Promise.resolve([...store.keys()].map((path) => new Request(ORIGIN + path))),
      delete: (request: Request) => Promise.resolve(store.delete(pathOf(request.url))),
    };
  };

  const scope: WorkerScope = {
    addEventListener: (type: string, listener: Listener) => {
      listeners.set(type, listener);
    },
    caches: {
      delete: (name) => Promise.resolve(stores.delete(name)),
      keys: () => Promise.resolve([...stores.keys()]),
      match: (url) => {
        const holder = [...stores.values()].find((store) => store.has(pathOf(url)));
        return Promise.resolve(holder?.get(pathOf(url))?.clone());
      },
      open: (name) => Promise.resolve(open(name)),
    },
    fetch: (input) => {
      const path = pathOf(typeof input === "string" ? input : input.url);
      fetched.push(path);
      return Promise.resolve(network.respond(path));
    },
    location: { origin: ORIGIN },
    registration: {
      update: () => {
        network.updates++;
        return Promise.resolve();
      },
      unregister: () => {
        network.unregistered = true;
        return Promise.resolve(true);
      },
    },
    clients: {
      matchAll: () =>
        Promise.resolve(
          pages.map((url) => ({
            url,
            navigate: (to: string) => {
              reloaded.push(to);
              return Promise.resolve();
            },
          })),
        ),
    },
    // The delay is skipped: anything already answered beats it, anything still pending does not.
    setTimeout: (run) => Bun.sleep(0).then(run),
    skipWaiting: () => Promise.resolve(),
  };

  function fire(type: string, request: Request) {
    const work: Promise<unknown>[] = [];
    let answer: Promise<Response> | undefined;
    listeners.get(type)?.({
      request,
      respondWith: (response) => {
        answer = response;
      },
      waitUntil: (promise) => {
        work.push(promise);
      },
    });
    return { answer, done: () => Promise.all(work) };
  }

  async function dispatch(type: string, request = new Request(ORIGIN)) {
    const { answer, done } = fire(type, request);
    const response = await answer;
    await done();
    return response;
  }

  const navigation = (path: string) =>
    Object.defineProperty(new Request(ORIGIN + path), "mode", { value: "navigate" });
  const navigate = (path: string) => dispatch("fetch", navigation(path));
  // The response alone, for a server that never finishes the background work.
  const respondTo = (path: string) => fire("fetch", navigation(path)).answer;
  const pathsIn = (name: string) => [...(stores.get(name)?.keys() ?? [])];

  return { scope, stores, fetched, network, reloaded, dispatch, navigate, respondTo, pathsIn };
}
