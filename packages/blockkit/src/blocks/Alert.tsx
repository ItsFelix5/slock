import type { AlertBlock } from "@slock/types";
import { Icon, type IconName } from "@slock/ui";
import BkText from "../BkText";
import "./Alert.css";

const LEVEL_ICON: Record<NonNullable<AlertBlock["level"]>, IconName> = {
  default: "info-filled",
  error: "close-circle-filled",
  info: "info-filled",
  success: "check-circle-filled",
  warning: "warning-filled",
};

export default function Alert(props: { block: AlertBlock }) {
  const level = () => props.block.level ?? "default";
  return (
    <section class={`bk-alert bk-alert--${level()}`}>
      <Icon class="bk-alert-icon" name={LEVEL_ICON[level()]} size={16} />
      <BkText text={props.block.text} />
    </section>
  );
}
