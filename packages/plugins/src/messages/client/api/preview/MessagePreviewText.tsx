import { Mrkdwn } from "@slock/blockkit";
import { Icon } from "@slock/ui";
import { Show } from "solid-js";
import { type PreviewContent, previewBody, previewPlaceholder } from "./previewContent";
import "./MessagePreviewText.css";

const INLINE_MAX_CHARS = 300;

function clipInline(text: string) {
  if (text.length <= INLINE_MAX_CHARS) return text;
  const cut = text.slice(0, INLINE_MAX_CHARS);
  const open = cut.lastIndexOf("<");
  return open > cut.lastIndexOf(">") ? cut.slice(0, open) : cut;
}

export default function MessagePreviewText(props: PreviewContent & { inline?: boolean }) {
  const text = () => {
    const { text: body } = previewBody(props);
    return props.inline ? clipInline(body) : body;
  };
  const placeholder = () => (text() ? undefined : previewPlaceholder(props));
  return (
    <Show fallback={<Mrkdwn inline={props.inline} text={text()} />} when={placeholder()}>
      {(shown) => (
        <span class="message-placeholder">
          <Icon name={shown().icon} size={12} />
          <span class="truncate">
            <Show fallback={shown().label} when={shown().markdown}>
              <Mrkdwn inline text={shown().label.replace(/\s*\n\s*/g, " ")} />
            </Show>
          </span>
        </span>
      )}
    </Show>
  );
}
