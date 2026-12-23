import type { ChannelId } from "@slock/types";
import { Popover } from "@slock/ui";
import type { JSX } from "@solidjs/web";
import { createSignal } from "solid-js";
import HuddlePeekCard from "./HuddlePeekCard";
import "./HuddlePeek.css";

export default function HuddlePeek(props: {
  align?: "start" | "end";
  channelId: ChannelId;
  children: (toggle: () => void) => JSX.Element;
}) {
  const [open, setOpen] = createSignal(false);
  const close = () => setOpen(false);
  return (
    <Popover
      align={props.align}
      onClose={close}
      open={open()}
      panelClass="huddle-peek flex-col"
      trigger={props.children(() => setOpen(!open()))}
    >
      <HuddlePeekCard channelId={props.channelId} close={close} />
    </Popover>
  );
}
