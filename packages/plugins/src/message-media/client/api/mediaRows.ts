import { clamp } from "@slock/core";
import type { SlackFile } from "@slock/types";
import { constrainMediaDimensions } from "@slock/ui";

const MAX_WIDTH = 360;
const MAX_HEIGHT = 320;
const ROW_LENGTH = 2;
const MIN_TILE_RATIO = 0.45;
const MAX_TILE_RATIO = 2.5;

export interface MediaTile {
  file: SlackFile;
  height: number;
  width: number;
}

function singleTile(file: SlackFile): MediaTile {
  return {
    file,
    ...constrainMediaDimensions(file.width, file.height, MAX_WIDTH, MAX_HEIGHT, MAX_WIDTH, 180),
  };
}

function galleryRow(files: SlackFile[]): MediaTile[] {
  const shapes = files.map((file) => ({
    file,
    ratio:
      file.width && file.height
        ? clamp(file.width / file.height, MIN_TILE_RATIO, MAX_TILE_RATIO)
        : 1,
  }));
  const ratioSum = shapes.reduce((sum, shape) => sum + shape.ratio, 0);
  const height = Math.min(MAX_HEIGHT, MAX_WIDTH / ratioSum);
  return shapes.map(({ file, ratio }) => ({ file, height, width: height * ratio }));
}

export function mediaRows(files: SlackFile[]): MediaTile[][] {
  if (files.length === 1) return [files.map(singleTile)];
  return Array.from({ length: Math.ceil(files.length / ROW_LENGTH) }, (_, row) =>
    galleryRow(files.slice(row * ROW_LENGTH, (row + 1) * ROW_LENGTH)),
  );
}

export function rowStyle(tiles: MediaTile[]) {
  return {
    "grid-template-columns": tiles.map((tile) => `minmax(0, ${tile.width}fr)`).join(" "),
    "max-width": `${tiles.reduce((sum, tile) => sum + tile.width, 0)}px`,
  };
}
