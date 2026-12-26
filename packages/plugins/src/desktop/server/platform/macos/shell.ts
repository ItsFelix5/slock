import type { Notice, Shell, ShellActions } from "../platform";

// The menu bar icon lives in a small osascript program, which reports clicks on stdout.
export const TRAY_SCRIPT = `
ObjC.import("Cocoa");
ObjC.bindFunction("getppid", ["int", []]);
function run(argv) {
  const app = $.NSApplication.sharedApplication;
  app.setActivationPolicy($.NSApplicationActivationPolicyAccessory);
  const out = $.NSFileHandle.fileHandleWithStandardOutput;
  const say = (line) => out.writeData($(line + "\\n").dataUsingEncoding($.NSUTF8StringEncoding));
  ObjC.registerSubclass({
    name: "SlockTray",
    methods: {
      "open:": { types: ["void", ["id"]], implementation: () => say("open") },
      "quit:": { types: ["void", ["id"]], implementation: () => say("quit") },
      "read:": {
        types: ["void", ["id"]],
        implementation: (note) => {
          const data = note.userInfo.objectForKey($.NSFileHandleNotificationDataItem);
          if (Number(data.length) === 0) return;
          const text = $.NSString.alloc.initWithDataEncoding(data, $.NSUTF8StringEncoding).js;
          const marked = text.trim().split("\\n").pop() === "unread 1";
          item.button.title = $(marked ? "●" : image.isNil() ? "slock" : "");
          say(marked ? "marked" : "cleared");
          input.readInBackgroundAndNotify;
        },
      },
      "check:": {
        types: ["void", ["id"]],
        implementation: () => { if ($.getppid() === 1) app.terminate(app); },
      },
    },
  });
  const target = $.SlockTray.alloc.init;
  const input = $.NSFileHandle.fileHandleWithStandardInput;
  const item = $.NSStatusBar.systemStatusBar.statusItemWithLength(-1);
  const image = $.NSImage.alloc.initWithContentsOfFile($(argv[0] || ""));
  if (image.isNil()) item.button.title = $("slock");
  else {
    image.setSize($.NSMakeSize(18, 18));
    item.button.image = image;
  }
  const menu = $.NSMenu.alloc.init;
  for (const [title, action] of [["Open", "open:"], ["Quit", "quit:"]]) {
    const entry = $.NSMenuItem.alloc.initWithTitleActionKeyEquivalent($(title), action, $(""));
    entry.target = target;
    menu.addItem(entry);
  }
  item.menu = menu;
  $.NSTimer.scheduledTimerWithTimeIntervalTargetSelectorUserInfoRepeats(2, target, "check:", $(), true);
  $.NSNotificationCenter.defaultCenter.addObserverSelectorNameObject(
    target, "read:", $.NSFileHandleReadCompletionNotification, input,
  );
  input.readInBackgroundAndNotify;
  say("ready");
  app.run;
}
`;

// Text goes in as arguments, never into the script. The leading "-" stops option parsing on
// none of them.
export const notifyCommand = ({ body, title }: Notice) => [
  "/usr/bin/osascript",
  "-e",
  "on run argv",
  "-e",
  "display notification (item 3 of argv) with title (item 2 of argv)",
  "-e",
  "end run",
  "slock",
  title,
  body,
];

async function lines(stream: ReadableStream<Uint8Array>, heard: (line: string) => void) {
  const decoder = new TextDecoder();
  let rest = "";
  for await (const chunk of stream) {
    const parts = (rest + decoder.decode(chunk, { stream: true })).split("\n");
    rest = parts.pop() ?? "";
    for (const part of parts) heard(part);
  }
}

export function connectMac(
  { activate, quit }: ShellActions,
  icon: string | undefined,
  notify: (notice: Notice) => Promise<void>,
): Promise<Shell> {
  let shown = false;
  const tray = Bun.spawn(
    ["/usr/bin/osascript", "-l", "JavaScript", "-e", TRAY_SCRIPT, icon ?? ""],
    { stderr: "inherit", stdin: "pipe", stdout: "pipe" },
  );
  void lines(tray.stdout, (line) => {
    if (line === "ready") shown = true;
    else if (line === "open") activate();
    else if (line === "quit") quit();
  }).catch((error) => console.error("lost the menu bar icon", error));
  void tray.exited.then(() => {
    shown = false;
  });
  const stop = () => tray.kill();
  process.on("exit", stop);
  let marked = false;
  const unread = (on: boolean) => {
    if (on === marked || !shown) return;
    marked = on;
    tray.stdin.write(`unread ${on ? 1 : 0}\n`);
    tray.stdin.flush();
  };
  return Promise.resolve({ close: stop, notify, trayShown: () => shown, unread });
}
