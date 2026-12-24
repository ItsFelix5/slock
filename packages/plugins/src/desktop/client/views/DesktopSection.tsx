import { service } from "@slock/core/solid";
import { InlineFeedback, Switch } from "@slock/ui";
import type { DesktopSettings } from "../../protocol/wire";

const feedback = service("feedback");

export default function DesktopSection(props: {
  onChange: (next: Partial<DesktopSettings>) => void;
  settings: DesktopSettings;
}) {
  return (
    <div class="settings-section">
      <div class="settings-row flex-between">
        <div class="settings-row-label">Start in the background at login</div>
        <Switch
          checked={props.settings.autostart}
          onChange={(autostart) => props.onChange({ autostart })}
        />
      </div>
      <div class="settings-row flex-between">
        <div class="settings-row-label">
          Stay signed in for notifications
          <div class="text-dim">Keeps your Slack sign-in in the system keyring.</div>
        </div>
        <Switch
          checked={props.settings.staySignedIn}
          onChange={(staySignedIn) => props.onChange({ staySignedIn })}
        />
      </div>
      <InlineFeedback feedback={feedback.get("desktop-app")} />
    </div>
  );
}
