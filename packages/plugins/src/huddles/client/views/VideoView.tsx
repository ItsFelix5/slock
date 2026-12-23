import { createEffect } from "solid-js";
import "./Tile.css";

export default function VideoView(props: {
  contain: boolean;
  mirrored: boolean;
  stream: MediaStream;
}) {
  let video: HTMLVideoElement | undefined;
  createEffect(
    () => props.stream,
    (stream) => {
      if (video) video.srcObject = stream;
    },
  );
  return (
    <video
      autoplay
      class={["huddle-video fill", { contain: props.contain, mirrored: props.mirrored }]}
      muted
      playsinline
      ref={video}
    />
  );
}
