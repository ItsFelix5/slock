import { decode, encode } from "./marshal";
import { Reader } from "./reader";
import { isVariant, list, type Variant } from "./signature";
import { Writer } from "./writer";

export const CALL = 1;
export const RETURN = 2;
export const ERROR = 3;
export const SIGNAL = 4;

const FIELDS = {
  destination: 6,
  errorName: 4,
  interface: 2,
  member: 3,
  path: 1,
  replySerial: 5,
  sender: 7,
  signature: 8,
};

export type Message = {
  type: number;
  serial: number;
  flags: number;
  path?: string;
  interface?: string;
  member?: string;
  errorName?: string;
  replySerial?: number;
  destination?: string;
  sender?: string;
  sig: string;
  body: unknown[];
};

export function frame(message: Message): Uint8Array {
  const body = message.sig ? encode(message.sig, message.body) : [];
  const fields: [number, Variant][] = [];
  const add = (code: number, sig: string, value: unknown) => {
    if (value !== undefined) fields.push([code, { sig, value }]);
  };
  add(FIELDS.path, "o", message.path);
  add(FIELDS.interface, "s", message.interface);
  add(FIELDS.member, "s", message.member);
  add(FIELDS.errorName, "s", message.errorName);
  add(FIELDS.replySerial, "u", message.replySerial);
  add(FIELDS.destination, "s", message.destination);
  add(FIELDS.signature, "g", message.sig || undefined);
  const writer = new Writer();
  writer.bytes.push("l".charCodeAt(0), message.type, message.flags, 1);
  writer.write("u", body.length);
  writer.write("u", message.serial);
  writer.write("a(yv)", fields);
  writer.align(8);
  return Uint8Array.from([...writer.bytes, ...body]);
}

export function frameLength(data: Uint8Array): number | undefined {
  if (data.length < 16) return;
  const view = new DataView(data.buffer, data.byteOffset);
  return ((16 + view.getUint32(12, true) + 7) & ~7) + view.getUint32(4, true);
}

export function parse(data: Uint8Array): Message {
  const reader = new Reader(data);
  reader.at = 1;
  const type = reader.byte();
  const flags = reader.byte();
  reader.byte();
  const bodyLength = reader.uint32();
  const serial = reader.uint32();
  const fields = new Map<unknown, unknown>(
    list(reader.read("a(yv)")).map((field) => {
      const [code, variant] = list(field);
      return [code, isVariant(variant) ? variant.value : undefined];
    }),
  );
  reader.align(8);
  const text = (code: number) => (fields.has(code) ? String(fields.get(code)) : undefined);
  const sig = text(FIELDS.signature) ?? "";
  const replySerial = fields.get(FIELDS.replySerial);
  return {
    body: sig ? decode(sig, data.subarray(reader.at, reader.at + bodyLength)) : [],
    destination: text(FIELDS.destination),
    errorName: text(FIELDS.errorName),
    flags,
    interface: text(FIELDS.interface),
    member: text(FIELDS.member),
    path: text(FIELDS.path),
    replySerial: replySerial === undefined ? undefined : Number(replySerial),
    sender: text(FIELDS.sender),
    serial,
    sig,
    type,
  };
}
