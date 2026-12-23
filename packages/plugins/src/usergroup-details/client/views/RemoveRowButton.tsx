import { IconButton } from "@slock/ui";

interface RemoveRowButtonProps {
  disabled?: boolean;
  label: string;
  onClick: () => void;
}

export default function RemoveRowButton(props: RemoveRowButtonProps) {
  return (
    <IconButton
      class="usergroup-details-row-remove busy"
      disabled={props.disabled}
      icon="close-filled"
      iconSize={14}
      aria-label={props.label}
      onClick={props.onClick}
    />
  );
}
