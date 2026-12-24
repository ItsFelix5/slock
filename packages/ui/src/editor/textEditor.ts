import type { EditorRange } from "./editorTarget";
import type { Attributes, Op } from "./prose/opList";
import type { Source } from "./prose/source";

export interface TextEditor {
  readonly root: HTMLElement;
  getFormat(index: number): Attributes;
  getLength(): number;
  getSelection(): EditorRange | null;
  mapEmbeds(kind: string, map: (value: unknown) => unknown): void;
  onChange(listener: (source: Source) => void): () => void;
  replaceOps(index: number, deleteCount: number, ops: readonly Op[], source?: Source): number;
  setSelection(index: number, length: number, source: Source): void;
  textBefore(index: number): string;
}
