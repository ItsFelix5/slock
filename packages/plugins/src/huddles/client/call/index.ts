import { errorMessage } from "@slock/core";
import { service } from "@slock/core/solid";
import type { ChannelId, UserId } from "@slock/types";
import { createSignal, createStore, reconcile } from "solid-js";
import { ENDING_MESSAGES, type Ending } from "../chime/endings";
import type { ServerFrame } from "../chime/frames";
import { createSession, type RemoteVideo, type Session } from "../chime/session";
import type { Quality } from "../chime/stats";
import { isScreen, screenAttendee } from "../chime/videoPlan";
import type { Preferences } from "../preferences";
import { type JoinedRoom, joinRoom, nearestRegion, setRoomCaptions } from "../requests";
import { createCamera } from "./camera";
import { CAPTIONS_TOPIC, type CaptionLine, decodeCaptions, mergeCaptions } from "./captions";
import type { DeviceKind } from "./devices";
import { createMicrophone } from "./microphone";
import { createPeers } from "./peers";
import { createPeopleTracker, type Person } from "./people";
import { createScreenShare } from "./screenShare";
import { createSpeaker } from "./speaker";
import { type CallVideo, remoteVideo } from "./videos";

const env = service("env");

type CallStatus = "connected" | "joining" | "reconnecting";

export interface ActiveCall {
  channelId: ChannelId;
  joined?: JoinedRoom;
  status: CallStatus;
}

export function createCall(deps: {
  onChange: (change: "joined" | "left", channelId: ChannelId) => void;
  onMutedBy: (userId: UserId) => void;
  onNotice: (message: string) => void;
  onProblem: (message: string) => void;
  preferences: Preferences;
  selfId: () => UserId | undefined;
}) {
  const { preferences } = deps;
  const [active, setActive] = createSignal<ActiveCall>();
  const [muted, setMutedSignal] = createSignal(false);
  const [quality, setQuality] = createSignal<Quality>("good");
  const [remoteVideos, setRemoteVideos] = createSignal<RemoteVideo[]>([]);
  const [captions, setCaptions] = createSignal<CaptionLine[]>();
  const [roster, setRoster] = createStore<{ people: Person[] }>({ people: [] });
  const tracker = createPeopleTracker(env.now);
  let call: ActiveCall | undefined;
  let session: Session | undefined;

  const microphone = createMicrophone({
    deviceId: () => preferences.deviceId("audioinput"),
    noiseSuppression: preferences.noiseSuppression,
    onLost: () => void reopenMicrophone(),
    onMutedSpeech: () => deps.onNotice("You're muted"),
    onProblem: deps.onProblem,
  });
  const camera = createCamera({
    deviceId: () => preferences.deviceId("videoinput"),
    onProblem: deps.onProblem,
    send: (video) => session?.setVideo(video),
  });
  const speaker = createSpeaker({
    deviceId: () => preferences.deviceId("audiooutput"),
    onBlocked: () => deps.onNotice("Click anywhere to hear the huddle"),
    volume: preferences.volume,
  });
  const screen = createScreenShare({
    onRefused: () => deps.onProblem("Your screen share was stopped"),
  });
  const peers = createPeers({
    onKicked: () => {
      deps.onProblem(ENDING_MESSAGES.removed);
      leave();
    },
    onMuteRequest: (by) => {
      setMuted(true);
      deps.onMutedBy(by);
    },
    send: (topic, data) => session?.sendData(topic, data),
  });

  function publish(next: ActiveCall | undefined) {
    call = next;
    setActive(next);
  }

  function publishPeople(people: Person[]) {
    setRoster((draft) => {
      reconcile(people, "attendeeId")(draft.people);
    });
  }

  async function reopenMicrophone() {
    const track = await microphone.open();
    await session?.setMicrophone(track);
  }

  function setMuted(next: boolean) {
    setMutedSignal(next);
    microphone.setMuted(next);
    session?.setMuted(next);
    if (!(next || microphone.available())) void reopenMicrophone();
  }

  function onFrame(frame: ServerFrame) {
    if (frame.type === "audioStreams") publishPeople(tracker.streams(frame.streams));
    if (frame.type === "audioMetadata") publishPeople(tracker.levels(frame.levels));
    if (frame.type !== "data") return;
    for (const message of frame.messages) {
      if (message.topic !== CAPTIONS_TOPIC) peers.receive(message);
      else if (captions())
        setCaptions(
          (lines) => lines && mergeCaptions(lines, decodeCaptions(message.data, env.now())),
        );
    }
  }

  function onVideos(videos: RemoteVideo[]) {
    setRemoteVideos(videos);
    camera.setOtherCameras(videos.filter((video) => !isScreen(video.attendeeId)).length);
  }

  function finish(ending: Ending) {
    const ended = call;
    if (!ended) return;
    publish(undefined);
    session = undefined;
    screen.stop();
    peers.stop();
    microphone.close();
    speaker.stop();
    camera.close();
    setQuality("good");
    tracker.clear();
    publishPeople([]);
    setRemoteVideos([]);
    setCaptions(undefined);
    if (ENDING_MESSAGES[ending]) deps.onProblem(ENDING_MESSAGES[ending]);
    deps.onChange("left", ended.channelId);
  }

  function leave() {
    if (!call) return;
    if (captions()) void toggleCaptions();
    peers.stop();
    screen.stop();
    if (session) session.leave();
    else finish("left");
  }

  function connect(joined: JoinedRoom, audio: MediaStreamTrack, channelId: ChannelId) {
    const { huddle, media } = joined;
    const selfId = deps.selfId();
    let announced = false;
    publish({ channelId, joined, status: "joining" });
    const next = createSession(
      media,
      { audio: microphone.track() ?? audio, muted: muted() },
      {
        onAudio: (stream) => void speaker.play(stream),
        onEnded: (ending) => {
          if (session === next) finish(ending);
        },
        onFrame,
        onQuality: (next) => setQuality(next),
        onStatus: (status) => {
          if (session !== next) return;
          publish({ channelId, joined, status });
          if (status === "reconnecting") {
            setQuality("good");
            return tracker.clear();
          }
          if (selfId)
            peers.start({ attendeeId: media.attendeeId, roomId: huddle.id, userId: selfId });
          if (!announced) deps.onChange("joined", channelId);
          announced = true;
        },
        onVideos,
      },
    );
    session = next;
    return next.connect();
  }

  async function join(
    channelId: ChannelId,
    options: { camera?: boolean; invite?: () => Promise<JoinedRoom | undefined>; muted: boolean },
  ) {
    if (call?.channelId === channelId) return;
    leave();
    const attempt: ActiveCall = { channelId, status: "joining" };
    publish(attempt);
    setMutedSignal(options.muted);
    microphone.setMuted(options.muted);
    const [region, audio] = await Promise.all([nearestRegion(), microphone.open()]);
    if (call !== attempt) return;
    try {
      const joined = await joinRoom(channelId, region).catch(async (error) => {
        // Guests rung into someone else's DM can't join by channel, only with the ring's own media
        const invited = await options.invite?.();
        if (!invited) throw error;
        return invited;
      });
      if (call !== attempt) return;
      await connect(joined, audio, channelId);
      if (options.camera && call?.channelId === channelId) await camera.toggle();
    } catch (error) {
      if (call !== attempt) return;
      deps.onProblem(errorMessage(error));
      finish("left");
    }
  }

  async function toggleCaptions() {
    const roomId = call?.joined?.huddle.id;
    if (!roomId) return;
    const on = !captions();
    setCaptions(on ? [] : undefined);
    try {
      await setRoomCaptions(roomId, on);
    } catch (error) {
      if (!on) return;
      setCaptions(undefined);
      deps.onProblem(errorMessage(error));
    }
  }

  async function toggleScreen() {
    const media = call?.joined?.media;
    if (screen.stream()) return screen.stop();
    if (media) await screen.start(media).catch((error) => deps.onProblem(errorMessage(error)));
  }

  async function chooseDevice(kind: DeviceKind, id: string) {
    preferences.setDeviceId(kind, id);
    if (kind === "audiooutput") return speaker.applyDevice();
    if (kind === "videoinput") return camera.reopen();
    if (call) await reopenMicrophone();
  }

  function videos(): CallVideo[] {
    const attendeeId = active()?.joined?.media.attendeeId;
    const userId = deps.selfId();
    const own = (screen: boolean, stream: MediaStream | undefined): CallVideo[] =>
      attendeeId && userId && stream ? [{ attendeeId, local: true, screen, stream, userId }] : [];
    return [
      ...own(true, screen.stream()),
      ...remoteVideos().flatMap(remoteVideo),
      ...own(false, camera.stream()),
    ];
  }

  return {
    active,
    cameraOn: () => !!camera.stream(),
    captions,
    chooseDevice,
    join,
    leave,
    microphoneAvailable: microphone.available,
    muted,
    people: () => roster.people,
    react: peers.react,
    reactionOf: peers.reactionOf,
    requestMute: peers.requestMute,
    setHeight({ attendeeId, screen: isShare }: CallVideo, pixels: number) {
      session?.setHeight(isShare ? screenAttendee(attendeeId) : attendeeId, pixels);
    },
    setMuted,
    setNoiseSuppression(on: boolean) {
      preferences.setNoiseSuppression(on);
      if (call) void reopenMicrophone();
    },
    setSticker: peers.setSticker,
    setVolume(volume: number) {
      preferences.setVolume(volume);
      speaker.applyVolume();
    },
    sharing: () => !!screen.stream(),
    sticker: () => peers.stickerOf(active()?.joined?.media.attendeeId ?? ""),
    stickerOf: peers.stickerOf,
    toggleCamera: camera.toggle,
    toggleCaptions,
    toggleScreen,
    videos,
    weak: () =>
      quality() === "poor" ||
      !!roster.people.find((person) => person.attendeeId === active()?.joined?.media.attendeeId)
        ?.weak,
  };
}

export type Call = ReturnType<typeof createCall>;
