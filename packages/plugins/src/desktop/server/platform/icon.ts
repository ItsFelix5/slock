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
