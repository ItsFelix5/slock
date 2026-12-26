import { Button } from "@slock/ui";
import { Show } from "solid-js";
import { parseMagicLogin } from "../../protocol/link";

// The same page Slack's own desktop app signs in with. It ends on a slack:// link.
function signInPage() {
  const params = new URLSearchParams({
    from_desktop_app: "1",
    ssb_instance_id: crypto.randomUUID(),
    ssb_vid: crypto.randomUUID().replaceAll("-", ""),
    v: "4.48.102",
  });
  return `https://app.slack.com/ssb/signin?${params}`;
}

export default function BrowserForm(props: {
  error: string | undefined;
  offered: string | undefined;
  onExpect: () => void;
  onLink: (link: string) => void;
}) {
  return (
    <div class="connect-account-fields flex-col">
      <Show when={props.offered}>
        {(link) => (
          <>
            <p class="text-dim">A sign-in link arrived. Continue only if you just asked for one.</p>
            <Button onClick={() => props.onLink(link())} variant="primary">
              Finish signing in
            </Button>
          </>
        )}
      </Show>
      <Button
        onClick={() => {
          props.onExpect();
          window.open(signInPage(), "_blank", "noopener");
        }}
        variant="primary"
      >
        Sign in with your browser
      </Button>
      <input
        autocomplete="off"
        class="connect-account-input field-surface"
        onInput={(event) => {
          const link = event.currentTarget.value;
          if (parseMagicLogin(link)) props.onLink(link);
        }}
        placeholder="Nothing happens? Paste the slack:// link here"
        spellcheck={false}
      />
      <p class="connect-account-error">{props.error}</p>
    </div>
  );
}
