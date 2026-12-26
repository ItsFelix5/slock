# Plan: desktop auto update

Not built. Today an update is one command, `bun ~/slock/plugin.js update`, run by you. See
[desktop-app.md](desktop-app.md#update-and-plugins).

## What already exists

- That command needs no git or checkout, and updates external plugins too.
- A newly built program takes over from the running one, and open windows reload.
- The installer swaps versions in one step, rolls back a swap that was interrupted, and no longer
  trips over a program that is still running on Windows.

## If it should ever happen by itself

The app holds your Slack sign-in, and an update is code from GitHub running next to it. Running the
command is you trusting that code. Anything automatic should therefore only tell you, until releases
are signed:

1. **Check.** Once a day, ask GitHub for the newest commit of what the instance was installed from.
   It sends nothing about you beyond what any download does.
2. **Tell.** A tray entry, "Update Slock", runs the same command and restarts. A setting turns the
   check off.
3. **Sign, then install by itself.** Tagged releases with a signature from a key built into the app,
   and the old version kept until the new one answers on the port.
