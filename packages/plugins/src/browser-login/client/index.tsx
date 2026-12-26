import { errorMessage, type Setup } from "@slock/core";
import { service } from "@slock/core/solid";
import { connectWith } from "@slock/slack/client";
import { takeOpenedParams } from "@slock/ui";
import { createSignal } from "solid-js";
import { createSignIn } from "./signIn";
import BrowserForm from "./views/BrowserForm";

const setup: Setup = (ctx) => {
  const account = service("account");
  const [busy, setBusy] = createSignal(false);
  const [error, setError] = createSignal<string>();
  const signIn = createSignIn({
    busy: (on) => void setBusy(on),
    connect: (link) =>
      connectWith("/api/browser-login/connect", { link }).then(() => account.restart()),
    failed: (reason) => setError(reason === undefined ? undefined : errorMessage(reason)),
  });

  ctx.add("realtime.handler", {
    run: (event) => {
      if (event.type === "desktop_show" && event.url) void signIn(event.url);
    },
    types: ["desktop_show"],
  });
  // The app may have had to open a window for the link.
  const [opened] = takeOpenedParams("slock:took:sign-in", "url");
  if (opened) void signIn(opened);

  ctx.add(
    "account.connect",
    () => <BrowserForm busy={busy()} error={error()} onLink={(link) => void signIn(link)} />,
    { order: 5 },
  );
};

export default setup;
