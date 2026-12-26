import { Button } from "@slock/ui";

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
  busy: boolean;
  error: string | undefined;
  onLink: (link: string) => void;
}) {
  let paste: HTMLInputElement | undefined;
  return (
    <div class="connect-account-fields flex-col">
      <Button
        disabled={props.busy}
        onClick={() => {
          // Ready for Ctrl+V on coming back, for when the link does not arrive by itself.
          paste?.focus();
          window.open(signInPage(), "_blank", "noopener");
        }}
        variant="primary"
      >
        {props.busy ? "Signing in…" : "Sign in with your browser"}
      </Button>
      <input
        autocomplete="off"
        class="connect-account-input field-surface"
        onInput={(event) => props.onLink(event.currentTarget.value)}
        placeholder="Nothing happens? Paste the slack:// link here"
        ref={(element) => {
          paste = element;
        }}
        spellcheck={false}
      />
      <p class="connect-account-error">{props.error}</p>
    </div>
  );
}
