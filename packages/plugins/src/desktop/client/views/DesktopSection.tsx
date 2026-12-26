import { service } from "@slock/core/solid";
import { InlineFeedback, Switch } from "@slock/ui";
import type { DesktopSettings } from "../../protocol/wire";

const feedback = service("feedback");

export default function DesktopSection(props: {
  onChange: (next: DesktopSettings) => void;
  settings: DesktopSettings;
}) {
  return (
    <div class="settings-section">
      <div class="settings-row flex-between">
        <div class="settings-row-label">
          Notify me when Slock is closed
          <div class="text-dim">
            Starts Slock when you log in, and keeps your Slack sign-in in the system keyring.
          </div>
        </div>
        <Switch
          checked={props.settings.background}
          onChange={(background) => props.onChange({ background })}
        />
      </div>
      <InlineFeedback feedback={feedback.get("desktop-app")} />
    </div>
  );
}
