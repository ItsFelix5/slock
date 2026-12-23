import { ICON_NAMES, Icon, type IconName, isOneOf } from "@slock/ui";

const SLACK_ICON_NAME_MAP: Record<string, IconName> = {
  clipboard: "copy",
  compass: "explore",
  cube: "blocks",
  gear: "settings",
  lightbulb: "emoji-objects",
  sparkle: "sparkles",
  upload: "file-upload",
};

function slackIconName(name: string): IconName {
  if (SLACK_ICON_NAME_MAP[name]) return SLACK_ICON_NAME_MAP[name];
  return isOneOf(name, ICON_NAMES) ? name : "help";
}

export function SlackIcon(props: { name: string; size?: number }) {
  return <Icon name={slackIconName(props.name)} size={props.size ?? 16} />;
}
