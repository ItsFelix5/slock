const CONFLICT_CODES = new Set(["unknown_anchor", "no_document", "stale_edit"]);
const PERMANENT_CODES = new Set([
  "edit_too_large",
  "invalid_content",
  "invalid_edit",
  "invalid_id",
  "invalid_indent",
  "invalid_layout",
  "invalid_level",
  "invalid_table",
  "line_too_long",
  "not_editable",
]);

export class CanvasEditError extends Error {
  readonly code: string;
  constructor(code: string) {
    super(code);
    this.name = "CanvasEditError";
    this.code = code;
  }
}

export function saveFailure(error: unknown) {
  const code = error instanceof CanvasEditError ? error.code : "network";
  const conflict = CONFLICT_CODES.has(code);
  const permanent = PERMANENT_CODES.has(code);
  // Slack may have applied a save whose reply never arrived.
  return { conflict, permanent, unknownOutcome: !(conflict || permanent) };
}
