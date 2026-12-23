import type { UserId } from "@slock/types";
import { type Reader, read } from "../chime/protobuf";
import { userOfExternalId } from "./people";

export const CAPTIONS_TOPIC = "aws:chime:transcription";

const PUNCTUATION = 2;
const KEPT_LINES = 50;

export interface CaptionLine {
  at: number;
  id: string;
  text: string;
  userId: UserId;
}

function linesOf(result: Reader, at: number): CaptionLine[] {
  const resultId = result.text(5);
  const lines: CaptionLine[] = [];
  for (const item of result.child(1)?.all(1) ?? []) {
    const word = item.text(1);
    const userId = userOfExternalId(item.text(4));
    const last = lines.at(-1);
    if (last && (item.uint(6) === PUNCTUATION || last.userId === userId)) {
      last.text += item.uint(6) === PUNCTUATION ? word : ` ${word}`;
      continue;
    }
    if (userId) lines.push({ at, id: `${resultId}:${lines.length}`, text: word, userId });
  }
  return lines;
}

export function decodeCaptions(data: Uint8Array, at: number): CaptionLine[] {
  return read(data)
    .all(1)
    .flatMap((event) => event.child(2)?.all(1) ?? [])
    .flatMap((result) => linesOf(result, at));
}

const resultOf = (line: CaptionLine) => line.id.slice(0, line.id.lastIndexOf(":"));

export function mergeCaptions(current: CaptionLine[], incoming: CaptionLine[]): CaptionLine[] {
  const revised = new Set(incoming.map(resultOf));
  const firstRevised = current.findIndex((line) => revised.has(resultOf(line)));
  const kept = current.filter((line) => !revised.has(resultOf(line)));
  const position = firstRevised === -1 ? kept.length : firstRevised;
  return [...kept.slice(0, position), ...incoming, ...kept.slice(position)].slice(-KEPT_LINES);
}
