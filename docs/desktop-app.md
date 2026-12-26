# Desktop app

The app is your own slock instance. It runs the server on your machine and talks to Slack
directly, so no one else's server ever holds your tokens. Linux, macOS and Windows.

If you trust a hosted instance, you do not need the app: install that site as a web app (PWA) from
your browser.

## Install

Needs Bun 1.5 and a Chromium-based browser. No git, and no checkout of this repository.

```sh
curl -fsSLO https://raw.githubusercontent.com/itsfelix5/slock/HEAD/packages/installer/src/bootstrap.ts
bun bootstrap.ts install desktop-app --compile --dir ~/slock   # shows the plan and asks
~/slock/slock --install   # app menu entry, asks about slack:// links
~/slock/slock --app
```

On Windows, in PowerShell, type `curl.exe` and `--dir $HOME\slock`, and the program is
`slock.exe`. `bootstrap.ts` can be deleted afterwards: the instance keeps its own copy. `--compile` is optional. Without it, run `bun ~/slock/server.js --app`; it
uses about 15 MB more memory. Once an instance has a binary, later installs and updates rebuild it.

## Update and plugins

```sh
bun ~/slock/plugin.js update                  # everything, external plugins too
bun ~/slock/plugin.js update <id>             # one plugin
bun ~/slock/plugin.js install <id|path|url>   # add one, from slock or from elsewhere
bun ~/slock/plugin.js uninstall <id>
bun ~/slock/plugin.js list
```

Each run downloads slock from GitHub into a temporary folder, builds the instance with it and
deletes it. `--ref <branch|tag|commit>` takes another version, and the instance remembers it.
External plugins are fetched again from the address they were installed from. Start Slock again
afterwards: the new build takes over from the running one, and the open window reloads.

## Signing in

- **Your browser.** "Sign in with your browser" opens Slack's sign-in page. It ends on a `slack://`
  link that the app trades for a session. If Slock does not own `slack://`, paste that link.
- **A copied request** (`curl-login`): you paste a request from your browser's devtools.
- In the Hack Club Slack, add `hackclub-login` for email codes.

Browser sign-in does what Slack's own desktop app does, which Slack does not document, so it can
stop working. A sign-in link that arrives unasked waits for you to confirm it, so that a page
cannot sign you into somebody else's account by opening one.

| Flag | |
|---|---|
| `--app` | Show the window, and stay in the tray when it closes |
| `--background` | No window at first, and stay running even without a tray. Used at login |
| `--browser=<path>` | Which browser to use, or set `SLOCK_BROWSER` |
| `--install`, `--uninstall` | Add or remove the app menu entry, `slack://` and login entries |
| `--slack-links`, `--no-slack-links` | With `--install`, take `slack://` or not, without asking |
| `-- <link>` | Open a `slack://` link. Nothing after `--` is read as a flag |

Without one of these flags the plugin does nothing, so it is harmless on a shared server.

"Notify me when Slock is closed", in Settings under Notifications, starts Slock at login and keeps
your sign-in so it can notify you. It is off until you turn it on.

## Shape

One background process, and one window when you want it.

- **Background process**: the slock server, listening on loopback only, plus a tray icon and
  desktop notifications.
- **Window**: your Chromium-based browser in app mode, showing the local server. No webview, no
  Electron, no second browser.

| | Linux | macOS | Windows |
|---|---|---|---|
| Tray and notifications | D-Bus | a small `osascript` helper | Win32, in the process |
| Starts at login through | `~/.config/autostart` | a LaunchAgent | the `Run` registry key |
| App menu and `slack://` | a `.desktop` file | `~/Applications/Slock.app` | Start menu and `HKCU\Software\Classes` |
| Session kept in | libsecret keyring | Keychain | Credential Manager |

Without a tray (GNOME needs an extension for one) it exits 30 seconds after the last window closes,
unless that setting is on.

Quit in the tray menu closes the window too. Where the system will not allow that, the window says
that Slock has quit, and comes back to life when you start it again. The next window opens where the
last one was.

If another program holds the port (5175), a notification says so.

## One window

Starting it again, the tray's Open, a notification and a `slack://` link all go to the window that
is already open. A second start hands over to the first through the local server.

Bringing that window to the front is up to the system, and is best effort:

- **Windows** raises it.
- **macOS** asks once for permission to control the browser. Without it, the browser comes forward.
- **Linux** raises it on X11 if `wmctrl` is installed. On Wayland no program may do that.

Where it could not be raised, the page shows an "already open" notification to click.

## slack:// links

`--install` asks whether the app should handle `slack://` **in place of the official Slack app**.
Without an answer, as in a script, it does not. `--uninstall` gives it back. The same links work
when clicked inside a message, in the app and in the web app.

| Link | Opens |
|---|---|
| `slack://channel?team=&id=` | The channel, or with `&message=<ts>` and `&thread_ts=` a message |
| `slack://user?team=&id=` | A direct message |
| `slack://file?team=&id=` | The file |
| `slack://app?team=&id=` | The app, with `&tab=home` its Home tab |
| `slack://open` | The window |

A link into another workspace you are signed in to switches to it. Sign-in links
(`slack://…/magic-login/…`) sign you in.

## Cost

Idle in the background on Linux, Bun 1.5, compiled:

| | |
|---|---|
| Resident memory | 33 MB, of which 3.4 MB is private to the process |
| CPU | none measurable over 30 s |
| On disk | 46 MB binary and 18 MB of client files |

On CI runners with a window open, the process used 39 MB on macOS, where the menu bar helper is a
second process on top, and 31 MB on Windows, where the tray's messages are checked ten times a
second. The binary is 42 MB on macOS and 77 MB on Windows.

This does not include an open window, which is a browser page.

## Notifications

| State | Who notifies |
|---|---|
| A window is open | The page, as in the browser |
| No window | The server, using the same rules |

The tray icon turns red when something arrived while no window was open (macOS shows a dot beside
it), and the window title starts with the number of mentions and unread direct messages. If Slack
stops accepting your sign-in, one notification says so.

The server opens its own Slack gateway only while no window is connected. It never sends `tickle`,
so it does not make you look active. The page sends the server a copy of your rules whenever they
change. Anything temporary in it carries its end time, so an old copy cannot silence you for good.

## Security

- The address is `http://slock.localhost:<port>`, not `localhost`. Cookies ignore ports, so on
  plain `localhost` any other local web server you visit would receive your Slack tokens.
- It listens on `127.0.0.1` and `::1` only, and refuses other host names and origins.
- Nothing about your sign-in is stored unless you turn on "Notify me when Slock is closed", which
  puts it in the system keyring. Signing out deletes it.
- The browser, including its extensions, can read the page. Someone who does not trust that should
  use a browser profile without extensions.

## Limits

- With "Notify me when Slock is closed" off, there are no notifications after a restart until a
  window has been opened.
- Huddle invites do not ring with no window open.
- Focus schedules do not start by themselves with no window open.
- Changes to your rules or preferences made on another device reach the server only after a window
  has seen them. Do Not Disturb is followed live.
- Active account only.
- Notifications have no sender avatar.
- **macOS**: with no window open, clicking a notification does not open the message.
- **Windows**: while the tray menu is open, the app waits for it, pages included.
- **Windows**: clicking a notification opens the most recent one.
- Relayed actions, such as broadcasting a reply, are a Slack slash command that the workspace's
  relay handles. The relay sees that message, never your token.

## What has been checked

CI (`.github/workflows/desktop.yml`) builds the app on Linux, macOS and Windows, installs it, opens
a real Chrome window, sends it a `slack://` link through the system and uninstalls it. It is not
signed in to Slack and cannot click anything. These still need a real machine:

- Clicking the tray or menu bar icon and notifications.
- The tray icon on KDE, on GNOME with its extension, and on others.
- Raising the window.
- The Linux keyring entry. Those for macOS and Windows are tested.
- Every sign-in method from `slock.localhost`. Browser sign-in has only met a fake Slack.
- Real Slack.

## Later

- Publish builds with their source revision, so a download can be checked.
