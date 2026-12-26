import { mkdir, rm } from "node:fs/promises";
import { join } from "node:path";
import { pngToIcns } from "../icon";
import { type PlatformOptions, type Run, schemesFor } from "../platform";

export const BUNDLE_ID = "app.slock.Desktop";
const LSREGISTER =
  "/System/Library/Frameworks/CoreServices.framework/Frameworks/LaunchServices.framework/Support/lsregister";
const PLUTIL = "/usr/bin/plutil";

const literal = (text: string) => `"${text.replaceAll("\\", "\\\\").replaceAll('"', '\\"')}"`;

// The handler for slack:// has to be an app bundle. This one only starts the real program, and
// `quoted form of` keeps whatever is in a link from reaching the shell as anything but text.
export function appletScript(self: string[]): string[] {
  const command = self.map((part) => `quoted form of ${literal(part)}`).join(' & " " & ');
  const start = (rest: string) => `do shell script ${command} & ${rest} & " > /dev/null 2>&1 &"`;
  return [
    "on run",
    start('" --app"'),
    "end run",
    "on open location link",
    start('" --app -- " & quoted form of link'),
    "end open location",
  ];
}

const plistEdits = (schemes: string[]): string[][] => [
  ["-replace", "CFBundleIdentifier", "-string", BUNDLE_ID],
  // No dock icon for a launcher that quits at once.
  ["-replace", "LSUIElement", "-bool", "true"],
  [
    "-replace",
    "CFBundleURLTypes",
    "-json",
    JSON.stringify([{ CFBundleURLName: "Slack link", CFBundleURLSchemes: schemes }]),
  ],
];

export async function installBundle(
  app: string,
  { icon, run, self }: PlatformOptions,
  slackLinks: boolean,
) {
  const must = async (command: string[]) => {
    if ((await run(command)) !== 0) throw new Error(`${command[0]} failed`);
  };
  await rm(app, { force: true, recursive: true });
  await mkdir(join(app, ".."), { recursive: true });
  const lines = appletScript(self).flatMap((line) => ["-e", line]);
  await must(["/usr/bin/osacompile", "-o", app, ...lines]);
  const plist = join(app, "Contents/Info.plist");
  for (const edit of plistEdits(schemesFor(slackLinks))) await must([PLUTIL, ...edit, plist]);
  if (icon) {
    const png = await Bun.file(icon).bytes();
    await Bun.write(join(app, "Contents/Resources/applet.icns"), pngToIcns(png));
    // Newer osacompile also names an icon in an asset catalogue, which would win over ours.
    await run([PLUTIL, "-remove", "CFBundleIconName", plist]);
  }
  // Editing the bundle broke its signature, and Apple silicon will not run it like that.
  await must(["/usr/bin/codesign", "--force", "--sign", "-", app]);
  await must([LSREGISTER, "-f", app]);
  if (slackLinks) await run(defaultHandler());
}

const defaultHandler = () => [
  "/usr/bin/osascript",
  "-l",
  "JavaScript",
  "-e",
  `ObjC.import("CoreServices"); $.LSSetDefaultHandlerForURLScheme($("slack"), $("${BUNDLE_ID}"));`,
];

export async function removeBundle(app: string, run: Run) {
  const plist = Bun.file(join(app, "Contents/Info.plist"));
  if (!((await plist.exists()) && (await plist.text()).includes(BUNDLE_ID))) return;
  await run([LSREGISTER, "-u", app]);
  await rm(app, { force: true, recursive: true });
}

const xml = (text: string) =>
  text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");

export function launchAgent(command: string[]): string {
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">',
    '<plist version="1.0">',
    "<dict>",
    `  <key>Label</key><string>${BUNDLE_ID}</string>`,
    "  <key>ProgramArguments</key>",
    "  <array>",
    ...command.map((part) => `    <string>${xml(part)}</string>`),
    "  </array>",
    "  <key>RunAtLoad</key><true/>",
    "</dict>",
    "</plist>",
    "",
  ].join("\n");
}
