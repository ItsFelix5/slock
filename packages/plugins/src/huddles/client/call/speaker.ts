const UNBLOCKING_EVENTS = ["click", "keydown"] as const;

export function createSpeaker(deps: {
  deviceId: () => string;
  onBlocked: () => void;
  volume: () => number;
}) {
  let output: HTMLAudioElement | undefined;

  async function applyDevice() {
    // Safari has no setSinkId and always plays on the system output
    if (output && "setSinkId" in output) await output.setSinkId(deps.deviceId()).catch(() => {});
  }

  function resume() {
    for (const type of UNBLOCKING_EVENTS) document.removeEventListener(type, resume, true);
    void output?.play();
  }

  return {
    applyDevice,
    applyVolume() {
      if (output) output.volume = deps.volume();
    },
    async play(stream: MediaStream) {
      output ??= new Audio();
      output.srcObject = stream;
      output.volume = deps.volume();
      await applyDevice();
      try {
        await output?.play();
      } catch (error) {
        // Joining from a desktop notification has no click in the page, so autoplay is refused
        if (!(error instanceof DOMException && error.name === "NotAllowedError")) return;
        deps.onBlocked();
        for (const type of UNBLOCKING_EVENTS) document.addEventListener(type, resume, true);
      }
    },
    stop() {
      output?.pause();
      output = undefined;
      resume();
    },
  };
}
