import { Reader } from "./reader";
import { split } from "./signature";
import { Writer } from "./writer";

export function encode(sig: string, values: unknown[]): number[] {
  const writer = new Writer();
  for (const [index, part] of split(sig).entries()) writer.write(part, values[index]);
  return writer.bytes;
}

export function decode(sig: string, data: Uint8Array): unknown[] {
  const reader = new Reader(data);
  return split(sig).map((part) => reader.read(part));
}
