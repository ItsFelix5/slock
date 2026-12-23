const VARINT = 0;
const FIXED64 = 1;
const BYTES = 2;
const FIXED32 = 5;
const FIXED_SIZES: Record<number, number> = { [FIXED64]: 8, [FIXED32]: 4 };

const encoder = new TextEncoder();
const decoder = new TextDecoder();

export function concat(...parts: Uint8Array[]): Uint8Array<ArrayBuffer> {
  const joined = new Uint8Array(parts.reduce((size, part) => size + part.length, 0));
  let offset = 0;
  for (const part of parts) {
    joined.set(part, offset);
    offset += part.length;
  }
  return joined;
}

function varint(value: number): number[] {
  const bytes: number[] = [];
  let rest = value;
  while (rest > 127) {
    bytes.push((rest % 128) + 128);
    rest = Math.floor(rest / 128);
  }
  return [...bytes, rest];
}

export const uint = (field: number, value: number) =>
  Uint8Array.from([...varint(field * 8 + VARINT), ...varint(value)]);

export const flag = (field: number, value: boolean) => uint(field, value ? 1 : 0);

export const bytes = (field: number, value: Uint8Array) =>
  concat(Uint8Array.from([...varint(field * 8 + BYTES), ...varint(value.length)]), value);

export const text = (field: number, value: string) => bytes(field, encoder.encode(value));

export const nested = (field: number, ...parts: Uint8Array[]) => bytes(field, concat(...parts));

type FieldValue = number | Uint8Array;

export interface Reader {
  all(field: number): Reader[];
  bytes(field: number): Uint8Array | undefined;
  child(field: number): Reader | undefined;
  flag(field: number): boolean | undefined;
  text(field: number): string;
  texts(field: number): string[];
  uint(field: number): number | undefined;
}

function parseFields(data: Uint8Array): Map<number, FieldValue[]> {
  const fields = new Map<number, FieldValue[]>();
  let offset = 0;

  function take(size: number): Uint8Array {
    if (offset + size > data.length) throw new Error("truncated protobuf");
    const slice = data.subarray(offset, offset + size);
    offset += size;
    return slice;
  }

  function readVarint(): number {
    let value = 0;
    for (let scale = 1; ; scale *= 128) {
      const [byte = 0] = take(1);
      value += (byte & 127) * scale;
      if (byte < 128) return value;
    }
  }

  while (offset < data.length) {
    const key = readVarint();
    const wireType = key % 8;
    const fixed = FIXED_SIZES[wireType];
    if (wireType !== VARINT && wireType !== BYTES && fixed === undefined)
      throw new Error(`unknown protobuf wire type ${wireType}`);
    const value = wireType === VARINT ? readVarint() : take(fixed ?? readVarint());
    const field = Math.floor(key / 8);
    fields.set(field, [...(fields.get(field) ?? []), value]);
  }
  return fields;
}

export function read(data: Uint8Array): Reader {
  const fields = parseFields(data);
  const chunks = (field: number) =>
    (fields.get(field) ?? []).filter((value) => value instanceof Uint8Array);
  const uintOf = (field: number) => {
    const value = fields.get(field)?.at(-1);
    return typeof value === "number" ? value : undefined;
  };
  const child = (field: number) => {
    const chunk = chunks(field).at(-1);
    return chunk && read(chunk);
  };
  return {
    all: (field) => chunks(field).map(read),
    bytes: (field) => chunks(field).at(-1),
    child,
    flag: (field) => {
      const value = uintOf(field);
      return value === undefined ? undefined : value !== 0;
    },
    text: (field) => decoder.decode(chunks(field).at(-1)),
    texts: (field) => chunks(field).map((chunk) => decoder.decode(chunk)),
    uint: uintOf,
  };
}
