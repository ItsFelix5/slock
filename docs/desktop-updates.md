# Plan: desktop auto update

Not built. Today an update is `git pull`, `bun plugin update`, then starting the app again.

## What already exists

- A newly built program takes over from the running one, and open windows reload.
- The installer swaps versions in one step, rolls back a swap that was interrupted, and no longer
  trips over a program that is still running on Windows.

## The plan

1. **Releases.** On a version tag, CI builds the instance for Linux, macOS and Windows and attaches
   one archive per system to a GitHub release, with a manifest naming the version and the SHA-256 of
   each archive.
2. **Signature.** CI signs the manifest with an Ed25519 key kept in the repository's secrets. The
   public key is built into the app. An archive whose manifest does not verify is thrown away, so a
   tampered release page or download is not enough to run code.
3. **Check.** Once a day the app fetches the latest manifest. It sends nothing about you beyond what
   any download does. Only installs made from a release check: an instance you built yourself, maybe
   with other plugins, is never overwritten.
4. **Apply.** Download beside the instance, verify, then do the installer's swap. Restart at once if
   no window is open, otherwise when you pick "Restart to update" in the tray menu.
5. **Fall back.** Keep the old version until the new one has answered on the port. If it never does,
   put the old one back.

## The risk

The app holds your Slack sign-in. Whoever can sign a release can run code next to it, which is the
trust the app exists to avoid. So the default should be to tell you and wait for a click, with a
switch to install by itself and one to never check.

## To verify before building

- Apple silicon runs a downloaded, ad hoc signed build without a Gatekeeper prompt.
- Windows Defender and SmartScreen leave a replaced `slock.exe` alone.
- A swap of a running instance on Windows, end to end. CI covers only setting the old version aside.

## Order of work

Releases and signature first, which also gives people a download that needs no Bun. Then check and
tell. Installing by itself last.
