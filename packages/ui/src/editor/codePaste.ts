const MIN_CODE_LINES = 5;
const MIN_CODE_RATIO = 0.5;
const FENCE = "```";
const LINE_SPLIT_RE = /\r?\n/;

const CODE_LINE_RE =
  /[{};]\s*$|^\s*(?:\/\/|\/\*|\*\/|#include|import\s|export\s|const\s|let\s|var\s|function\s|def\s|class\s|return\b|if\s*\(|for\s*\()|=>|\)\s*\{|^(?: {2,}|\t)\S/;

export function looksLikeCode(text: string) {
  if (text.includes(FENCE)) return false;
  const lines = text.split(LINE_SPLIT_RE).filter((line) => line.trim());
  if (lines.length < MIN_CODE_LINES) return false;
  return lines.filter((line) => CODE_LINE_RE.test(line)).length / lines.length >= MIN_CODE_RATIO;
}

export function fenceCode(text: string) {
  return `${FENCE}\n${text}\n${FENCE}`;
}
