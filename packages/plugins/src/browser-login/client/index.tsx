import { errorMessage, type Setup } from "@slock/core";
import { service } from "@slock/core/solid";
import { connectWith } from "@slock/slack/client";
import { takeOpenedParams } from "@slock/ui";
import { createSignal } from "solid-js";
import { parseMagicLogin } from "../protocol/link";
import { createSignIn } from "./signIn";
import BrowserForm from "./views/BrowserForm";

const setup: Setup = (ctx) => {
  const account = service("account");
  const [offered, setOffered] = createSignal<string>();
  const [error, setError] = createSignal<string>();
  const signIn = createSignIn({
    connect: (link) =>
      connectWith("/api/browser-login/connect", { link }).then(() => account.restart()),
    failed: (reason) => setError(reason === undefined ? undefined : errorMessage(reason)),
    offer: (link) => void setOffered(link),
  });

  ctx.add("realtime.handler", {
    run: (event) => {
      if (event.type === "desktop_show" && event.url) signIn.arrived(event.url);
    },
    types: ["desktop_show"],
  });
  // The app may have had to open a window for the link.
  const [opened] = takeOpenedParams("slock:took:sign-in", "url");
  if (opened && parseMagicLogin(opened)) signIn.arrived(opened);

  ctx.add(
    "account.connect",
    () => (
      <BrowserForm
        error={error()}
        offered={offered()}
        onExpect={signIn.expect}
        onLink={(link) => void signIn.use(link)}
      />
    ),
    { order: 5 },
  );
};

export default setup;
