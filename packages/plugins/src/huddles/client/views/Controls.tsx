import { lazyChunk, service } from "@slock/core/solid";
import type { ChannelId } from "@slock/types";
import { Button, IconButton, Popover } from "@slock/ui";
import { createSignal, Show } from "solid-js";
import "./Controls.css";
import { AudioMenu, CameraMenu } from "./deviceMenus";
import StickerMenu from "./StickerMenu";

const FloatingEmojiPicker = lazyChunk(
  () => import("@slock/plugins/emoji/client/api/FloatingEmojiPicker"),
);
const ComposeUserPicker = lazyChunk(
  () => import("@slock/plugins/composer/client/api/pickers/ComposeUserPicker"),
);

const huddles = service("huddles");

export function MicrophoneButton(props: { size: "lg" | "md" }) {
  const { call } = huddles;
  const silent = () => call.muted() || !call.microphoneAvailable();
  return (
    <IconButton
      class={["huddle-control", { "huddle-control-off": silent() }]}
      icon={silent() ? "microphone-off-filled" : "microphone-filled"}
      onClick={() => call.setMuted(!silent())}
      size={props.size}
    />
  );
}

function ReactionButton() {
  const [open, setOpen] = createSignal(false);
  let anchor: HTMLDivElement | undefined;
  return (
    <div ref={anchor}>
      <IconButton
        active={open()}
        class="huddle-control"
        icon="emoji"
        onClick={() => setOpen(!open())}
        size="lg"
      />
      <Show when={open()}>
        <FloatingEmojiPicker
          anchor={() => anchor}
          onClose={() => setOpen(false)}
          onSelect={huddles.call.react}
          open
        />
      </Show>
    </div>
  );
}

function InviteButton(props: { channelId: ChannelId }) {
  const [open, setOpen] = createSignal(false);
  return (
    <Popover
      onClose={() => setOpen(false)}
      open={open()}
      placement="top"
      trigger={
        <IconButton
          active={open()}
          class="huddle-control"
          icon="user-add"
          onClick={() => setOpen(!open())}
          size="lg"
        />
      }
    >
      <ComposeUserPicker
        excludeUserIds={huddles.call.people().map((person) => person.userId)}
        onClose={() => setOpen(false)}
        onSelect={(userId) => {
          setOpen(false);
          void huddles.invite(props.channelId, userId);
        }}
      />
    </Popover>
  );
}

export default function Controls(props: { channelId: ChannelId }) {
  const { call } = huddles;
  return (
    <div class="huddle-controls flex-center" role="toolbar">
      <div class="huddle-control-group flex-align-center">
        <div class="huddle-control-pair flex-align-center">
          <MicrophoneButton size="lg" />
          <AudioMenu />
        </div>
        <div class="huddle-control-pair flex-align-center">
          <IconButton
            active={call.cameraOn()}
            class="huddle-control"
            icon={call.cameraOn() ? "video-filled" : "video-off"}
            onClick={() => void call.toggleCamera()}
            size="lg"
          />
          <CameraMenu />
        </div>
        <IconButton
          active={call.sharing()}
          class="huddle-control"
          icon={call.sharing() ? "screen-off" : "screen-share"}
          onClick={() => void call.toggleScreen()}
          size="lg"
        />
      </div>
      <div class="huddle-control-group flex-align-center">
        <div class="huddle-control-pair flex-align-center">
          <StickerMenu />
        </div>
        <ReactionButton />
      </div>
      <div class="huddle-control-group flex-align-center">
        <IconButton
          active={!!call.captions()}
          class="huddle-control"
          icon={call.captions() ? "closed-caption-filled" : "closed-caption"}
          onClick={() => void call.toggleCaptions()}
          size="lg"
        />
        <IconButton
          class="huddle-control"
          icon="threads"
          onClick={() => huddles.openThread(props.channelId)}
          size="lg"
        />
        <InviteButton channelId={props.channelId} />
      </div>
      <Button class="huddle-leave" onClick={huddles.leave} variant="danger">
        Leave
      </Button>
    </div>
  );
}
