import { parseArgs } from "node:util";

export type Options = {
  action: "run" | "install" | "uninstall";
  background: boolean;
  browser: string | undefined;
};

// Undefined means this server was not started as the app, and the plugin stays out of the way.
export function parseOptions(
  argv: string[],
  env: Record<string, string | undefined>,
): Options | undefined {
  const { values } = parseArgs({
    args: argv,
    options: {
      app: { type: "boolean" },
      background: { type: "boolean" },
      browser: { type: "string" },
      install: { type: "boolean" },
      uninstall: { type: "boolean" },
    },
    strict: false,
  });
  const action = values.install ? "install" : values.uninstall ? "uninstall" : "run";
  if (action === "run" && !(values.app || values.background)) return;
  const browser = typeof values.browser === "string" ? values.browser : env.SLOCK_BROWSER;
  return { action, background: !!values.background, browser: browser || undefined };
}
