type Note = { at: number; hz: number; seconds: number };

const SOUNDS = {
  joined: [
    { at: 0, hz: 523.25, seconds: 0.14 },
    { at: 0.09, hz: 783.99, seconds: 0.22 },
  ],
  left: [
    { at: 0, hz: 659.25, seconds: 0.14 },
    { at: 0.09, hz: 440, seconds: 0.22 },
  ],
  ring: [
    { at: 0, hz: 659.25, seconds: 0.35 },
    { at: 0.22, hz: 783.99, seconds: 0.35 },
    { at: 0.44, hz: 987.77, seconds: 0.6 },
  ],
} satisfies Record<string, Note[]>;

const GAIN = 0.12;
const ATTACK_SECONDS = 0.012;
const SILENT = 0.0001;

export type Sound = keyof typeof SOUNDS;

export function playSound(sound: Sound) {
  const context = new AudioContext();
  const notes: Note[] = SOUNDS[sound];
  for (const { at, hz, seconds } of notes) {
    const start = context.currentTime + at;
    const tone = context.createOscillator();
    const volume = context.createGain();
    tone.frequency.value = hz;
    volume.gain.setValueAtTime(SILENT, start);
    volume.gain.exponentialRampToValueAtTime(GAIN, start + ATTACK_SECONDS);
    volume.gain.exponentialRampToValueAtTime(SILENT, start + seconds);
    tone.connect(volume).connect(context.destination);
    tone.start(start);
    tone.stop(start + seconds);
    if (at === notes.at(-1)?.at) tone.addEventListener("ended", () => void context.close());
  }
}
