import { errorMessage } from "@slock/core";

export type DeviceKind = "audioinput" | "audiooutput" | "videoinput";

const CAMERA_SIZE = { height: { ideal: 720 }, width: { ideal: 1280 } };
const SCREEN_FRAMERATE = 15;

const BLOCKED: Record<string, string> = {
  camera: "Allow the camera in your browser's site settings",
  microphone: "Allow the microphone in your browser's site settings",
};
const MISSING: Record<string, string> = {
  camera: "No camera found",
  microphone: "No microphone found",
};

function deviceError(device: "camera" | "microphone", error: unknown): Error {
  const name = error instanceof DOMException ? error.name : "";
  const known =
    name === "NotAllowedError" ? BLOCKED[device] : name === "NotFoundError" ? MISSING[device] : "";
  return new Error(known || errorMessage(error, `Couldn't start the ${device}`));
}

function mediaDevices(): MediaDevices {
  // Browsers hide mediaDevices on plain http, even though the type says it is always there
  if (!window.isSecureContext) throw new Error("Huddles need https");
  return navigator.mediaDevices;
}

function firstTrack(stream: MediaStream): MediaStreamTrack {
  const [track] = stream.getTracks();
  if (!track) throw new Error("The browser gave an empty stream");
  return track;
}

async function openDevice(
  device: "camera" | "microphone",
  deviceId: string,
  constraintsFor: (chosen: MediaTrackConstraints) => MediaStreamConstraints,
): Promise<MediaStreamTrack> {
  const devices = mediaDevices();
  const open = async (chosen: MediaTrackConstraints) =>
    firstTrack(await devices.getUserMedia(constraintsFor(chosen)));
  try {
    return await open(deviceId ? { deviceId: { exact: deviceId } } : {});
  } catch (error) {
    const unplugged =
      deviceId && error instanceof DOMException && error.name === "OverconstrainedError";
    if (!unplugged) throw deviceError(device, error);
    return open({}).catch((retryError) => {
      throw deviceError(device, retryError);
    });
  }
}

export const openMicrophone = (deviceId: string, noiseSuppression: boolean) =>
  openDevice("microphone", deviceId, (chosen) => ({
    audio: { ...chosen, autoGainControl: true, echoCancellation: true, noiseSuppression },
  }));

export const openCamera = (deviceId: string) =>
  openDevice("camera", deviceId, (chosen) => ({ video: { ...chosen, ...CAMERA_SIZE } }));

export async function openScreen(): Promise<MediaStream | undefined> {
  try {
    const stream = await mediaDevices().getDisplayMedia({
      audio: true,
      video: { frameRate: { max: SCREEN_FRAMERATE } },
    });
    for (const track of stream.getVideoTracks()) track.contentHint = "detail";
    return stream;
  } catch (error) {
    if (error instanceof DOMException && error.name === "NotAllowedError") return;
    throw error;
  }
}

export async function listDevices(kind: DeviceKind): Promise<MediaDeviceInfo[]> {
  const devices = await mediaDevices().enumerateDevices();
  return devices.filter((device) => device.kind === kind && device.deviceId);
}

export function createSilence() {
  const context = new AudioContext();
  const destination = context.createMediaStreamDestination();
  return { close: () => void context.close(), track: firstTrack(destination.stream) };
}
