# Desktop app plan

Goal: opens fast, small in memory, close to nothing while only the tray is running. Linux first.

## Shape

- **Window**: slock installed as an app in the user's own Chromium-based browser. No webview, no
  Electron, no second profile. If the browser is already running, a window costs only its own tab.
- **Tray**: a small Rust agent that holds one socket to the slock server and shows notifications.
  No window toolkit, no JavaScript runtime.

Rejected: Tauri and `wry` both render with WebKitGTK on Linux. A tray process written in Bun
idles at about 25 MB resident (measured, Bun 1.4.5). The agent should need 2–8 MB, which is an
estimate until step 1 measures it.

## Already done

- The `app-cache` plugin: a service worker, so a warm start gets its page and code from disk.
  After a deploy, the first open still shows the previous build.
- The canvas and search editor loads on demand (about 165 kB less script at startup).
- Off-screen message rows skip layout and paint.

## Behaviour

| State | Who notifies |
|---|---|
| A linked page is open | The page, as today. The server sends the agent nothing |
| No page open | The server runs the notification rules and sends the agent what to show |

The server opens a Slack gateway for an agent only while no linked page is connected. The agent
never sends `tickle`, so it does not make the user look active.

## Pieces

### 1. Shared notification rules

The server has to make the same decision as the page, from the same code.

- Move the pure parts of `notification-groups` (`groups`, `levels`, `policy`) and `notifications`
  (`classify`, `senders`) into each plugin's `protocol/`, public through `contract.ts`.
- Pull the decision out of `show()` in `notifications/client/store.ts` into a pure `decide()`.
  The page and the server both call it.
- Move the pingword matcher from `blockkit` (client only) to `slack`.

### 2. `desktop` plugin

Client half:

- A "Link desktop app" setting.
- Sends a rules snapshot when rules change: groups, levels, pingwords, focus overrides, DND.
  Anything temporary carries its expiry time (`dndUntil`, `overridesUntil`), so an old snapshot
  cannot silence everything forever.
- Signing out also unlinks the agent. Today sign-out only drops cookies.

Server half:

- Issues the agent's token and serves its socket.
- Keeps the latest snapshot in memory. The agent stores a copy and sends it again on reconnect,
  so the server stores nothing.
- Adds a `realtime.feed` point next to `realtime.event`, and `notifications/server` supplies the
  notification feed through it.

### 3. Agent, `packages/desktop`

- Single-threaded. Tray through `ksni` (StatusNotifierItem), socket through `tungstenite`,
  notifications over D-Bus.
- Tray menu: open slock, pause notifications, unlink, quit.
- Registers the `slock-agent:` URL scheme and an autostart entry.
- Needs a stub `package.json`, because `checkPackages` reads every `packages/*`. Tests live in
  `test/desktop/` through a Cargo `[[test]] path`. Add the package to `CLAUDE.md`.

### 4. Manifest

Add `"launch_handler": { "client_mode": "focus-existing" }` to
`installer/public/manifest.webmanifest`, so opening a link reuses the window.

## Linking

1. The user picks "Link desktop app" on a signed-in page.
2. The server seals the credentials into a token that only opens the notification feed, with an
   expiry. This needs one secret key per instance and nothing stored per user.
3. The page opens `slock-agent:<token>`, which the desktop passes to the agent. The token never
   goes through a server relay, so nobody else can claim it with a link of their own.
4. The page and agent share a pairing id, which is how the server knows a linked page is open.

The token cannot be revoked one at a time without server storage. To cut off a lost machine, end
that Slack session or rotate the instance key.

## Limits

- Huddle invites do not ring with no page open.
- Focus schedules do not start by themselves with no page open.
- Rule changes made on another device reach the agent only after a linked page has seen them.
- Active account only.

Web Push would remove the agent, but the server would have to keep Slack sessions.

## Order

Each step ends in something that can be checked before the next starts.

1. **Prototype**: a throwaway agent with a tray icon and one socket. Measure its memory. Check the
   unknowns below.
2. **Rules**: move them to shared code. No behaviour change; existing tests pass.
3. **Feed**: the `desktop` plugin and `realtime.feed`, tested against the fake Slack server.
4. **Agent**: linking, notifications, tray menu.
5. **Packaging**: release binary, autostart, install instructions.

## Unknowns to check in step 1

- Whether an installed web app registers `web+slock` links with the Linux desktop.
- Whether the agent can focus an already open window, on both X11 and Wayland.
- Whether `xdg-open` lands in the installed app or in a browser tab.
- The tray icon on GNOME, which needs an extension for StatusNotifierItem.
