// The NOTIFYICONDATAW structure for 64 bit Windows, which describes the tray icon and its balloon.
const SIZE = 976;

export const NIM = { add: 0, delete: 2, modify: 1 } as const;
export const CALLBACK_MESSAGE = 0x8001;
const NIF = { icon: 2, info: 0x10, message: 1, tip: 4 } as const;
// Use the icon given in hBalloonIcon or the tray icon, not a generic one.
const NIIF_USER = 4;

function writeWide(data: Buffer, offset: number, slots: number, text: string) {
  // One slot is kept for the terminating zero.
  data.write(text.slice(0, slots - 1), offset, "utf16le");
}

function empty(flags: number) {
  const data = Buffer.alloc(SIZE);
  data.writeUInt32LE(SIZE, 0);
  data.writeUInt32LE(1, 16);
  data.writeUInt32LE(flags, 20);
  return data;
}

// Window and icon handles are left for the thread that creates them to fill in.
export function iconData(tip: string): Buffer {
  const data = empty(NIF.message | NIF.icon | NIF.tip);
  data.writeUInt32LE(CALLBACK_MESSAGE, 24);
  writeWide(data, 40, 128, tip);
  return data;
}

export function balloonData(window: number, title: string, body: string): Buffer {
  const data = empty(NIF.info);
  data.writeBigUInt64LE(BigInt(window), 8);
  // Windows shows nothing at all for an empty body.
  writeWide(data, 304, 256, body || " ");
  writeWide(data, 820, 64, title);
  data.writeUInt32LE(NIIF_USER, 948);
  return data;
}
