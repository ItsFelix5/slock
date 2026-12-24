const RING = [0x61, 0x1f, 0x69];
const CORE = [0xff, 0xff, 0xff];

function coverage(distance: number, radius: number): number {
  return Math.max(0, Math.min(1, radius - distance + 0.5));
}

// A ring with a dot, drawn here so the tray needs no image file or decoder.
export function iconArgb(size: number): number[] {
  const out: number[] = [];
  const middle = (size - 1) / 2;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const distance = Math.hypot(x - middle, y - middle);
      const alpha = coverage(distance, size / 2 - 0.5) * 255;
      const inner = coverage(distance, size / 5);
      const colour = RING.map((c, i) => c * (1 - inner) + (CORE[i] ?? 0) * inner);
      out.push(Math.round(alpha), ...colour.map(Math.round));
    }
  }
  return out;
}
