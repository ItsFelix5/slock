import type { Node } from "prosemirror-model";

/**
 * Indexes count characters, embeds and line breaks (Quill style). Positions also count line open and close.
 */
export function indexLength(doc: Node): number {
  let length = 0;
  doc.forEach((child) => {
    length += child.type.name === "line" ? child.content.size + 1 : 1;
  });
  return length;
}

export function indexToPos(doc: Node, index: number): number {
  let at = 0;
  let found: number | undefined;
  doc.forEach((child, offset) => {
    if (found !== undefined) return;
    if (child.type.name === "line") {
      const { size } = child.content;
      if (index <= at + size) found = offset + 1 + Math.max(0, index - at);
      at += size + 1;
    } else {
      if (index <= at) found = offset;
      at += 1;
    }
  });
  return found ?? doc.content.size;
}

export function posToIndex(doc: Node, pos: number): number {
  let at = 0;
  let found: number | undefined;
  doc.forEach((child, offset) => {
    if (found !== undefined) return;
    if (pos <= offset) {
      found = at;
      return;
    }
    if (child.type.name === "line") {
      if (pos < offset + child.nodeSize)
        found = at + Math.min(pos - offset - 1, child.content.size);
      at += child.content.size + 1;
    } else at += 1;
  });
  return found ?? at;
}

export interface LineInfo {
  index: number;
  length: number;
  node: Node;
  pos: number;
}

export function lineAtIndex(doc: Node, index: number): LineInfo | undefined {
  let at = 0;
  let found: LineInfo | undefined;
  doc.forEach((child, offset) => {
    const length = child.type.name === "line" ? child.content.size + 1 : 1;
    if (!found && index < at + length) found = { index: at, length, node: child, pos: offset };
    at += length;
  });
  return found;
}

export function eachLine(doc: Node, visit: (line: LineInfo) => void) {
  let at = 0;
  doc.forEach((child, offset) => {
    const length = child.type.name === "line" ? child.content.size + 1 : 1;
    visit({ index: at, length, node: child, pos: offset });
    at += length;
  });
}
