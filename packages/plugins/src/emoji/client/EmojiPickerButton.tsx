import type { EmojiEntry } from "./api/emojiSearch";
import EmojiFace from "./EmojiFace";

export default function EmojiPickerButton(props: {
  active: boolean;
  entry: EmojiEntry;
  mine: boolean | undefined;
  onHover: () => void;
  onPick: (keepOpen: boolean) => void;
}) {
  return (
    <button
      aria-label={`:${props.entry.name}:`}
      class={[
        "emoji-picker-btn btn-reset flex-center",
        { active: props.active, mine: props.mine, reacted: props.mine === false },
      ]}
      onClick={(event) => props.onPick(event.shiftKey)}
      onMouseMove={props.onHover}
      tabindex={-1}
      type="button"
    >
      <EmojiFace entry={props.entry} />
    </button>
  );
}
