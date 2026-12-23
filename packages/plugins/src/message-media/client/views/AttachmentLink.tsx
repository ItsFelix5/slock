import type { JSX } from "@solidjs/web";
import { Show } from "solid-js";

export default function AttachmentLink(props: {
  children: JSX.Element;
  class: string;
  href: string | undefined;
}) {
  return (
    <Show fallback={<span class={props.class}>{props.children}</span>} when={props.href}>
      {(href) => (
        <a
          class={["attachment-link", props.class]}
          href={href()}
          rel="noopener noreferrer"
          target="_blank"
        >
          {props.children}
        </a>
      )}
    </Show>
  );
}
