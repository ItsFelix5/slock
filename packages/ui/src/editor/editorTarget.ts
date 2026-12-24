import type { InlineFormat } from "./formats";
import type { Attributes } from "./prose/opList";
import type { Source } from "./prose/source";

export interface EditorRange {
  index: number;
  length: number;
}

export interface TargetBounds {
  bottom: number;
  height: number;
  left: number;
  right: number;
  top: number;
  width: number;
}

export interface LinkSpan extends EditorRange {
  button: boolean;
  url: string;
}

export interface EditorTarget {
  readonly container: HTMLElement;
  readonly root: HTMLElement;
  readonly rootSelector: string;
  formatLine(range: EditorRange, name: string, value: unknown, source: Source): void;
  formatText(range: EditorRange, attributes: Attributes, source: Source): void;
  getBounds(range: EditorRange): TargetBounds | null;
  getFormat(range?: EditorRange): Attributes;
  getSelection(): EditorRange | null;
  getText(range: EditorRange): string;
  isEnabled(): boolean;
  linkAt(node: HTMLElement): LinkSpan | undefined;
  linkifyBeforeSubmit(): void;
  newline(): void;
  replaceText(range: EditorRange, text: string, attributes: Attributes, source: Source): void;
  setSelection(range: EditorRange, source: Source): void;
  subscribe(listener: () => void): () => void;
  toggleInline(name: InlineFormat): void;
}
