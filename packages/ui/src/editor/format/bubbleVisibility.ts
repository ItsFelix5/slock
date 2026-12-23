interface BubbleBounds {
  bottom: number;
  top: number;
}

export function visibleSpan(
  bounds: BubbleBounds,
  format: Record<string, unknown>,
  containerHeight: number,
) {
  const top = Math.max(bounds.top, 0);
  const height = Math.min(bounds.bottom, containerHeight) - top;
  return format["code-block"] || height <= 0 ? null : { height, top };
}
