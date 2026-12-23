export interface TileRect {
  height: number;
  left: number;
  top: number;
  width: number;
}

const RATIO = 16 / 9;
const GAP = 8;
const STRIP_SHARE = 0.22;
const MAX_STRIP = 140;

function sizeFor(columns: number, count: number, width: number, height: number) {
  const rows = Math.ceil(count / columns);
  const fitted = Math.min(
    (width - GAP * (columns - 1)) / columns,
    ((height - GAP * (rows - 1)) / rows) * RATIO,
  );
  return { columns, rows, width: Math.max(0, fitted) };
}

export function gridRects(count: number, width: number, height: number): TileRect[] {
  const options = Array.from({ length: count }, (_, index) =>
    sizeFor(index + 1, count, width, height),
  );
  const best = options.reduce((a, b) => (b.width > a.width ? b : a), sizeFor(1, 1, 0, 0));
  const tileHeight = best.width / RATIO;
  const top = (height - best.rows * tileHeight - (best.rows - 1) * GAP) / 2;
  return Array.from({ length: count }, (_, index) => {
    const row = Math.floor(index / best.columns);
    const inRow = Math.min(best.columns, count - row * best.columns);
    const left = (width - inRow * best.width - (inRow - 1) * GAP) / 2;
    return {
      height: tileHeight,
      left: left + (index % best.columns) * (best.width + GAP),
      top: top + row * (tileHeight + GAP),
      width: best.width,
    };
  });
}

export function stageRects(
  keys: string[],
  focused: string | undefined,
  width: number,
  height: number,
): Map<string, TileRect> {
  const others = keys.filter((key) => key !== focused);
  if (!focused || others.length === keys.length) {
    const rects = gridRects(keys.length, width, height);
    return new Map(keys.flatMap((key, index) => (rects[index] ? [[key, rects[index]]] : [])));
  }
  const strip = others.length > 0 ? Math.min(MAX_STRIP, height * STRIP_SHARE) : 0;
  const mainHeight = strip > 0 ? height - strip - GAP : height;
  const rects = gridRects(others.length, width, strip);
  return new Map([
    [focused, { height: mainHeight, left: 0, top: 0, width }],
    ...others.flatMap((key, index): [string, TileRect][] => {
      const rect = rects[index];
      return rect ? [[key, { ...rect, top: rect.top + mainHeight + GAP }]] : [];
    }),
  ]);
}
