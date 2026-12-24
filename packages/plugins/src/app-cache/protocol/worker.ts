// Bun's types give clone() a narrower Response than fetch() returns, and both get cached.
type Cacheable = ReturnType<Response["clone"]>;
type Keeper = { waitUntil(work: Promise<unknown>): void };
type PageRequest = Keeper & { request: Request; respondWith(response: Promise<Response>): void };

type ShellCache = {
  addAll(urls: string[]): Promise<void>;
  match(path: string): Promise<Response | undefined>;
  put(path: string, response: Cacheable): Promise<void>;
  keys(): Promise<readonly Request[]>;
  delete(request: Request): Promise<boolean>;
};

export type WorkerScope = {
  addEventListener(type: "install" | "activate", listener: (event: Keeper) => void): void;
  addEventListener(type: "fetch", listener: (event: PageRequest) => void): void;
  caches: {
    delete(name: string): Promise<boolean>;
    keys(): Promise<string[]>;
    match(url: string, options: { ignoreVary: boolean }): Promise<Response | undefined>;
    open(name: string): Promise<ShellCache>;
  };
  fetch(input: string | Request, init?: RequestInit): Promise<Response>;
  location: { origin: string };
  registration: { update(): Promise<unknown>; unregister(): Promise<boolean> };
  clients: { matchAll(options: { type: "window" }): Promise<readonly WorkerPage[]> };
  setTimeout(run: () => void, ms: number): unknown;
  skipWaiting(): Promise<void>;
};

type WorkerPage = { url: string; navigate(url: string): Promise<unknown> };

export type ShellBuild = { id: string; assets: string[] };

// Served to the browser as source text, so it must not refer to anything outside its own body.
export function appCacheWorker(scope: WorkerScope, build: ShellBuild): void {
  const pagesPrefix = "slock-pages-";
  const assetsPrefix = "slock-assets-";
  // Every thread has its own path, so the cached pages are capped.
  const maxPages = 50;
  // How long a page load waits for the server before the cached page is shown instead.
  const patienceMs = 100;
  const pagesName = pagesPrefix + build.id;
  const assetsName = assetsPrefix + build.id;
  const known = new Set(build.assets);
  const passedThrough = ["/api/", "/public/", "/sw.js", "/ws"];

  const isPage = (response: Cacheable) =>
    response.ok &&
    !response.redirected &&
    !!response.headers.get("content-type")?.startsWith("text/html");

  async function fromThisBuild(response: Cacheable): Promise<boolean> {
    const html = await response.clone().text();
    const linked = html.split('"').filter((part) => part.startsWith("/assets/"));
    return linked.length > 0 && linked.every((url) => known.has(url));
  }

  async function keep(path: string, response: Cacheable): Promise<void> {
    if (!(isPage(response) && (await fromThisBuild(response)))) return;
    const pages = await scope.caches.open(pagesName);
    await pages.put(path, response);
    const others = (await pages.keys()).filter((key) => new URL(key.url).pathname !== "/");
    await Promise.all(others.slice(0, -maxPages).map((key) => pages.delete(key)));
  }

  async function settle(path: string, fresh: Cacheable): Promise<void> {
    if (fresh.status >= 500) return;
    if (isPage(fresh) && (await fromThisBuild(fresh))) return keep(path, fresh);
    // A new deploy, or a sign-in wall in front of the server: the next load must use the network.
    await scope.caches.delete(pagesName);
    await scope.registration.update();
  }

  async function page(request: Request, path: string) {
    const pages = await scope.caches.open(pagesName);
    // The page for this exact path carries the server's preload hints for it.
    const cached = (await pages.match(path)) ?? (await pages.match("/"));
    const fresh = scope.fetch(request);
    const after = fresh.then((response) => settle(path, response.clone()));
    if (!cached) return { response: await fresh, after };
    // The network wins when it is quick, so a new deploy shows at once on a good connection.
    const quick = await Promise.race([
      fresh.catch(() => undefined),
      new Promise<undefined>((resolve) => scope.setTimeout(() => resolve(undefined), patienceMs)),
    ]);
    return { response: quick && quick.status < 500 ? quick : cached, after };
  }

  async function install(): Promise<void> {
    await (await scope.caches.open(assetsName)).addAll(build.assets);
    await keep("/", await scope.fetch("/", { cache: "no-cache" }));
    await scope.skipWaiting();
  }

  // Pages still open on the previous deploy keep loading its chunks, so one older set stays.
  async function activate(): Promise<void> {
    const names = await scope.caches.keys();
    const previous = names
      .filter((name) => name.startsWith(assetsPrefix) && name !== assetsName)
      .at(-1);
    const stale = names.filter(
      (name) =>
        (name.startsWith(assetsPrefix) && name !== assetsName && name !== previous) ||
        (name.startsWith(pagesPrefix) && name !== pagesName),
    );
    await Promise.all(stale.map((name) => scope.caches.delete(name)));
  }

  scope.addEventListener("install", (event) => event.waitUntil(install()));
  scope.addEventListener("activate", (event) => event.waitUntil(activate()));
  scope.addEventListener("fetch", (event) => {
    const { request } = event;
    const url = new URL(request.url);
    if (request.method !== "GET" || url.origin !== scope.location.origin) return;
    if (url.pathname.startsWith("/assets/")) {
      event.respondWith(
        scope.caches
          .match(request.url, { ignoreVary: true })
          .then((cached) => cached ?? scope.fetch(request)),
      );
      return;
    }
    if (request.mode !== "navigate") return;
    if (passedThrough.some((prefix) => url.pathname.startsWith(prefix))) return;
    const served = page(request, url.pathname);
    event.respondWith(served.then(({ response }) => response));
    // Being offline fails the refresh, and the cached page is then the right one to keep.
    event.waitUntil(served.then(({ after }) => after).catch(() => {}));
  });
}

// Takes the place of the worker above where there is no build to cache, such as under the dev
// server on the same port. It must be as self-contained.
export function retiringWorker(scope: WorkerScope): void {
  async function retire(): Promise<void> {
    const names = (await scope.caches.keys()).filter((name) => name.startsWith("slock-"));
    await Promise.all(names.map((name) => scope.caches.delete(name)));
    await scope.registration.unregister();
    // Only a page the old worker served needs another load; reloading with no caches would loop.
    if (names.length === 0) return;
    const open = await scope.clients.matchAll({ type: "window" });
    await Promise.all(open.map((client) => client.navigate(client.url)));
  }

  scope.addEventListener("install", (event) => event.waitUntil(scope.skipWaiting()));
  scope.addEventListener("activate", (event) => event.waitUntil(retire()));
}
