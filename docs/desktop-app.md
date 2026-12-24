# Desktop app

The app is your own slock instance. It runs the server on your machine and talks to Slack
directly, so no one else's server ever holds your tokens. Linux first.

If you trust a hosted instance, you do not need the app: install that site as a web app (PWA) from
your browser.

## Install

Needs Bun 1.5 and a Chromium-based browser.

```sh
bun plugin install core desktop --compile --dir ~/slock
~/slock/slock --install   # adds it to the app menu
~/slock/slock --app
```

`--compile` is optional. Without it, run `bun ~/slock/server.js --app`; it uses about 15 MB more
memory. Once an instance has a binary, later installs and updates rebuild it.

| Flag | |
|---|---|
| `--app` | Open a window, and stay in the tray when it closes |
| `--background` | No window at first, and stay running even without a tray. Used at login |
| `--browser=<path>` | Which browser to use, or set `SLOCK_BROWSER` |
| `--install`, `--uninstall` | Add or remove the app menu and login entries |

Without one of these flags the plugin does nothing, so it is harmless on a shared server.

"Start at login" and "Stay signed in for notifications" are in Settings, under Notifications.

## Shape

One background process, and a window when you want one.

- **Background process**: the slock server, listening on loopback only, plus a tray icon and
  desktop notifications over D-Bus.
- **Window**: your Chromium-based browser in app mode, showing the local server. No webview, no
  Electron, no second browser.

Starting it a second time opens a window from the one already running. Without a tray (GNOME needs
an extension for one) it exits 30 seconds after the last window closes, unless started with
`--background`.

## Cost

Measured on Bun 1.5, compiled, idle in the background:

| | |
|---|---|
| Resident memory | 33 MB, of which 3.4 MB is private to the process |
| CPU | none measurable over 30 s |
| On disk | 46 MB binary and 18 MB of client files |

This does not include an open window, which is a browser page.

## Notifications

| State | Who notifies |
|---|---|
| A window is open | The page, as in the browser |
| No window | The server, using the same rules |

The server opens its own Slack gateway only while no window is connected. It never sends `tickle`,
so it does not make you look active. The page sends the server a copy of your rules whenever they
change. Anything temporary in it carries its end time, so an old copy cannot silence you for good.

## Security

- The address is `http://slock.localhost:<port>`, not `localhost`. Cookies ignore ports, so on
  plain `localhost` any other local web server you visit would receive your Slack tokens.
- It listens on `127.0.0.1` and `::1` only, and refuses other host names and origins.
- Nothing about your sign-in is stored unless you turn on "Stay signed in for notifications", which
  puts it in the system keyring. Signing out deletes it.
- The browser, including its extensions, can read the page. Someone who does not trust that should
  use a browser profile without extensions.

## Limits

- Without "Stay signed in", there are no notifications after a restart until a window has been
  opened.
- Huddle invites do not ring with no window open.
- Focus schedules do not start by themselves with no window open.
- Changes to your rules or preferences made on another device reach the server only after a window
  has seen them. Do Not Disturb is followed live.
- Active account only.
- Notifications have no sender avatar.
- Clicking a notification always opens a new window. There is no way to raise an existing one.
- Relayed actions, such as broadcasting a reply, are a Slack slash command that the workspace's
  relay handles. The relay sees that message, never your token.

## Not yet checked on a real desktop

Tested against a private D-Bus bus with stand-ins for the tray and notification services, a fake
Slack and headless Chromium. These still need a real machine:

- The tray icon on KDE, on GNOME with its extension, and on others.
- Storing and reading the keyring entry. The test machine had no keyring.
- Every sign-in method from `slock.localhost`.
- Real Slack.

## Later

- Publish builds with their source revision, so a download can be checked.
- Windows and macOS. The window opens there, but there is no tray or notification support.
