import type { HuddleMedia } from "@slock/types";
import { createSignal } from "solid-js";
import { createSession, type Session } from "../chime/session";
import { SCREEN_VIDEO, screenAttendee } from "../chime/videoPlan";
import { createSilence, openScreen } from "./devices";

export function createScreenShare(deps: { onRefused: () => void }) {
  const [stream, setStream] = createSignal<MediaStream>();
  let session: Session | undefined;
  let shared: MediaStream | undefined;
  let silence: ReturnType<typeof createSilence> | undefined;
  let picking = false;
  let stops = 0;

  function release() {
    for (const track of shared?.getTracks() ?? []) track.stop();
    shared = undefined;
    silence?.close();
    silence = undefined;
    session = undefined;
    setStream(undefined);
  }

  // A shared screen joins Chime as its own attendee, with the same credentials plus a suffix
  async function start(media: HuddleMedia) {
    if (picking || session) return;
    picking = true;
    const ticket = stops;
    const picked = await openScreen().finally(() => {
      picking = false;
    });
    const [video] = picked?.getVideoTracks() ?? [];
    if (!(picked && video)) return;
    if (ticket !== stops) {
      for (const track of picked.getTracks()) track.stop();
      return;
    }
    silence = createSilence();
    const sharing = createSession(
      {
        ...media,
        attendeeId: screenAttendee(media.attendeeId),
        joinToken: screenAttendee(media.joinToken),
      },
      {
        audio: picked.getAudioTracks()[0] ?? silence.track,
        muted: false,
        video: { ...SCREEN_VIDEO, track: video },
      },
      {
        onEnded: (ending) => {
          if (session !== sharing) return;
          release();
          if (ending !== "left") deps.onRefused();
        },
        onStatus: () => {},
      },
    );
    session = sharing;
    shared = picked;
    setStream(picked);
    video.addEventListener("ended", () => sharing.leave());
    await sharing.connect();
  }

  return {
    start,
    stop() {
      stops++;
      session?.leave();
    },
    stream,
  };
}
