import type { JSX } from "@solidjs/web";
import Tooltip from "./Tooltip";

export default function TruncatedText(props: {
  children: JSX.Element;
  class?: string;
  text: string;
}) {
  let textRef: HTMLSpanElement | undefined;
  return (
    <Tooltip
      class="truncated-anchor"
      content={props.text}
      disabled={!textRef || textRef.scrollWidth <= textRef.clientWidth}
    >
      <span class={["truncate", props.class]} ref={textRef}>
        {props.children}
      </span>
    </Tooltip>
  );
}
