# Desktop app plan

The app is its own slock instance. It runs the server on your machine and talks to Slack
directly, so no one else's server ever holds your tokens. Linux first.

If you trust a hosted instance, you do not need the app: install that site as a web app (PWA) from
your browser.

## Shape

One background process, and a window when you want one.

- **Background process**: the slock server that `bun plugin` already builds, listening on loopback
  only, plus a tray icon and desktop notifications.
- **Window**: your Chromium-based browser, showing the local server as an installed web app. No
  webview, no Electron, no second browser.

You choose the plugins, as for any instance, and nothing updates unless you update it.

## Cost

Measured with the current `core` plugins on Bun 1.4.5:

| | |
|---|---|
| Server idle, resident memory | 43 MB, of which 8 MB is private to the process |
| On disk | about 125 MB, of which the Bun binary is 107 MB |

The tray footprint is therefore about 45 MB, not "nearly nothing". Getting far below that means
not keeping Bun running: a small native agent would have to hold the Slack socket and decide what
to notify, which duplicates the notification rules in a second language. Not worth it unless 45 MB
turns out to bother someone.

## Who notifies

| State | Who |
|---|---|
| A window is open | The page, as today |
| No window | The server, using the same rules |

The server opens its own Slack gateway only while no window is connected. It never sends `tickle`,
so it does not make you look active.

## Pieces

### 1. Loopback only

`core/server/serve.ts` binds `0.0.0.0`. Add a host option, default unchanged, and have the app
pass `127.0.0.1`. Reject requests whose `Host` is not the app's own.

The app's address is `http://slock.localhost:<port>`, not `localhost`. Cookies ignore ports, so on
plain `localhost` any other local web server you visit would receive your Slack tokens. Checked in
Chromium: it is a secure context, accepts `Secure` cookies and service workers, and its cookies do
not reach `localhost`.

### 2. Shared notification rules

The server has to make the same decision as the page, from the same code.

- Move the pure parts of `notification-groups` (`groups`, `levels`, `policy`) and `notifications`
  (`classify`, `senders`) into each plugin's `protocol/`, public through `contract.ts`.
- Pull the decision out of `show()` in `notifications/client/store.ts` into a pure `decide()`.
- Move the pingword matcher from `blockkit` (client only) to `slack`.

### 3. `desktop` plugin

Installed only in the app.

- The page sends the local server a rules snapshot when rules change. Temporary entries carry
  their expiry (`dndUntil`, `overridesUntil`), so an old snapshot cannot silence everything.
- "Stay signed in for notifications" saves the credentials and the snapshot with `Bun.secrets`,
  which uses the system keyring on Linux. Without it nothing is stored, and notifications stop
  when the app restarts until a window is opened. Signing out deletes both.
- A `realtime.feed` point next to `realtime.event`, so the server can consume the gateway itself.
  `notifications/server` supplies the notification feed through it.

### 4. Tray and notifications

A tray icon (StatusNotifierItem) and notifications over D-Bus. Menu: open, pause notifications,
quit. Try it in TypeScript inside the same process first. If the D-Bus libraries are not up to it,
use a small native helper that only draws what the server tells it to.

### 5. Packaging

Bun, `server.js` and `client/` in one folder, with an autostart entry and a launcher that opens
the window. A distribution needs a way to check what is in it: publish the source revision and
build it in CI.

## Already done, for the web app too

- Warm starts come from disk through a service worker. A server that answers within 100 ms is
  used directly, so the local app always shows the current build.
- Links, shares and the launcher reuse the open window.
- Icons for home screens that cannot use SVG.

## Limits

- Huddle invites do not ring with no window open.
- Focus schedules do not start by themselves with no window open.
- Rule changes made on another device reach the server only after a window has seen them.
- Active account only.
- Relayed actions, such as broadcasting a reply, are a Slack slash command that the workspace's
  relay handles. The relay sees that message, never your token.
- The browser, including its extensions, can read the page. Someone who does not trust that
  should use a browser profile without extensions.

## Order

Each step ends in something that can be checked before the next starts.

1. **Prototype**: the built server bound to loopback, with a tray icon and one notification.
   Check the unknowns below.
2. **Rules**: move them to shared code. No behaviour change; existing tests pass.
3. **Notifications**: the `desktop` plugin and `realtime.feed`, tested against the fake Slack
   server.
4. **Packaging**: release folder, autostart, install instructions.

## Unknowns to check in step 1

- A tray icon from Bun over D-Bus, including on GNOME, which needs an extension.
- Bringing an open window to the front from the tray, on X11 and Wayland.
- Whether every sign-in method works from `slock.localhost`.
