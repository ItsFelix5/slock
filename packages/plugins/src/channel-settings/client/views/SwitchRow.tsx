import { Switch } from "@slock/ui";
import "@slock/plugins/settings/client/api/SettingsForm.css";

export default function SwitchRow(props: {
  checked: boolean;
  disabled: boolean;
  label: string;
  onChange: (checked: boolean) => void;
}) {
  return (
    <label class="settings-row flex-between">
      <span class="settings-row-label">{props.label}</span>
      <Switch checked={props.checked} disabled={props.disabled} onChange={props.onChange} />
    </label>
  );
}
