import { deflateSync } from "node:zlib";

// Windows and macOS want their own icon containers. Both accept a PNG inside, unchanged.
export function pngToIco(png: Uint8Array): Uint8Array {
  const header = Buffer.alloc(22);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(1, 4);
  // Width and height stay 0, which means 256 or more.
  header.writeUInt16LE(1, 10);
  header.writeUInt16LE(32, 12);
  header.writeUInt32LE(png.length, 14);
  header.writeUInt32LE(header.length, 18);
  return Buffer.concat([header, png]);
}

// ic09 is the 512 pixel slot, the size of the app's own icon.
export function pngToIcns(png: Uint8Array): Uint8Array {
  const header = Buffer.alloc(16);
  header.write("icns", 0, "ascii");
  header.writeUInt32BE(16 + png.length, 4);
  header.write("ic09", 8, "ascii");
  header.writeUInt32BE(8 + png.length, 12);
  return Buffer.concat([header, png]);
}

const RING = [0x61, 0x1f, 0x69];
const ALERT = [0xd9, 0x1e, 0x4f];
const CORE = [0xff, 0xff, 0xff];

function coverage(distance: number, radius: number): number {
  return Math.max(0, Math.min(1, radius - distance + 0.5));
}

// A ring with a dot, red when something was missed. Drawn here so it needs no file or decoder.
export function iconArgb(size: number, unread = false): number[] {
  const out: number[] = [];
  const ring = unread ? ALERT : RING;
  const middle = (size - 1) / 2;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const distance = Math.hypot(x - middle, y - middle);
      const alpha = coverage(distance, size / 2 - 0.5) * 255;
      const inner = coverage(distance, size / 5);
      const colour = ring.map((c, i) => c * (1 - inner) + (CORE[i] ?? 0) * inner);
      out.push(Math.round(alpha), ...colour.map(Math.round));
    }
  }
  return out;
}

function chunk(type: string, data: Uint8Array): Buffer {
  const body = Buffer.concat([Buffer.from(type, "ascii"), data]);
  const out = Buffer.alloc(body.length + 8);
  out.writeUInt32BE(data.length, 0);
  body.copy(out, 4);
  out.writeUInt32BE(Number(Bun.hash.crc32(body)), body.length + 4);
  return out;
}

// The drawn icon as a PNG, for where raw pixels are not taken.
export function iconPng(size: number, unread = false): Uint8Array {
  const argb = iconArgb(size, unread);
  const header = Buffer.alloc(13);
  header.writeUInt32BE(size, 0);
  header.writeUInt32BE(size, 4);
  // Eight bits a channel, with alpha.
  header.set([8, 6], 8);
  // Each row starts with its filter, none.
  const rows = Buffer.alloc(size * (size * 4 + 1));
  for (let pixel = 0; pixel < size * size; pixel++) {
    const [alpha = 0, red = 0, green = 0, blue = 0] = argb.slice(pixel * 4, pixel * 4 + 4);
    rows.set([red, green, blue, alpha], pixel * 4 + Math.floor(pixel / size) + 1);
  }
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", header),
    chunk("IDAT", deflateSync(rows)),
    chunk("IEND", new Uint8Array()),
  ]);
}
