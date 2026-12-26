import { parseArgs } from "node:util";
import { LINK_RE } from "../protocol/wire";

export type Options = {
  action: "run" | "install" | "uninstall";
  background: boolean;
  browser: string | undefined;
  // A slack:// address the system asked the app to open.
  link: string | undefined;
  // Whether --install takes slack:// over. Undefined asks.
  slackLinks: boolean | undefined;
};

// Undefined means this server was not started as the app, and the plugin stays out of the way.
export function parseOptions(
  argv: string[],
  env: Record<string, string | undefined>,
): Options | undefined {
  // Nothing after `--` is a flag, so a crafted link cannot pass one.
  const end = argv.indexOf("--");
  const { values } = parseArgs({
    args: end === -1 ? argv : argv.slice(0, end),
    options: {
      app: { type: "boolean" },
      background: { type: "boolean" },
      browser: { type: "string" },
      install: { type: "boolean" },
      "no-slack-links": { type: "boolean" },
      "slack-links": { type: "boolean" },
      uninstall: { type: "boolean" },
    },
    strict: false,
  });
  const link = argv.find((arg) => LINK_RE.test(arg));
  const action = values.install ? "install" : values.uninstall ? "uninstall" : "run";
  if (action === "run" && !(values.app || values.background || link)) return;
  const browser = typeof values.browser === "string" ? values.browser : env.SLOCK_BROWSER;
  const slackLinks = values["slack-links"] ? true : values["no-slack-links"] ? false : undefined;
  return {
    action,
    background: !!values.background,
    browser: browser || undefined,
    link,
    slackLinks,
  };
}
