import { errorMessage } from "@slock/core";
import type { ConnectMethodProps } from "@slock/plugins/account/client/api";
import { connectWith } from "@slock/slack/client";
import "./CurlForm.css";

export default function CurlForm(props: ConnectMethodProps) {
  return (
    <>
      <p class="connect-account-divider curl-divider">
        paste a Slack request: open Slack in your browser, press F12, pick any “api” request under
        Network, then right-click → Copy as cURL
      </p>
      <textarea
        autocomplete="off"
        class="connect-account-input field-surface"
        onPaste={async (event) => {
          const text = event.clipboardData?.getData("text");
          if (!text) return;
          props.setError(null);
          try {
            await connectWith("/api/curl-login/connect", { curl: text });
            props.connected();
          } catch (e) {
            props.setError(errorMessage(e));
          }
        }}
        placeholder="curl 'https://your-workspace.slack.com/api/...' -H ..."
        rows={4}
        spellcheck={false}
      />
    </>
  );
}
