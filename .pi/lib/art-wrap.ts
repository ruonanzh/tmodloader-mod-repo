// Adapted from terraria-mod-repo's inline sheet preview.
import { readFileSync } from "node:fs";
import { imageEdge, previewScale } from "./art-context.ts";
import { encodePng, type PngImage } from "./art-png.ts";
import { blitNearest, cropPixels, type ArtCrop, newImage } from "./static-art.ts";

type Layout = { style: number; frames: [number, number][][] };

// Only split a regular strip. A style can include both directions of a chair.
// Save coordinates that wrap into different image rows need a custom draw map.
function furnitureCells(key: string, { width, height }: PngImage): ArtCrop[] | undefined {
  const tile = /^Images\/Tiles_(\d+)$/.exec(key);
  if (!tile) return;
  const objects: Record<string, { id: number; styles: Layout[] }> = JSON.parse(
    readFileSync(new URL("../../docs/game-data/tile-objects.json", import.meta.url), "utf8"),
  );
  const item = Object.values(objects).find((o) => o.id === Number(tile[1]));
  if (!item) return;
  const axis = width > height ? 0 : 1;
  const length = Math.max(width, height);
  const styles = new Map<number, number[]>();
  for (const { style, frames } of item.styles) {
    const starts = styles.get(style) ?? [];
    for (const [x, y] of frames.flat()) {
      if (x < 0 || y < 0 || x + 16 > width || y + 16 > height) return;
      starts.push(axis ? y : x);
    }
    styles.set(style, starts);
  }
  if (styles.size < 2) return;
  const spans = [...styles.values()].map((a) => [Math.min(...a), Math.max(...a) + 16]);
  spans.sort((a, b) => a[0] - b[0]);
  const step = spans[1][0];
  if (step * spans.length < length) return;
  const cells: ArtCrop[] = [];
  for (const [start, end] of spans) {
    if (start !== cells.length * step || end > start + step) return;
    const size = Math.min(step, length - start);
    cells.push(axis ? [0, start, width, size] : [start, 0, size, height]);
  }
  return cells;
}

export function wrapSheet(images: PngImage[], cells?: readonly ArtCrop[], key?: string) {
  const { width, height } = images[0];
  if (Math.max(width, height) < 8 * Math.min(width, height)) return;
  if (images.some((p) => p.width !== width || p.height !== height)) return;
  const unit = cells ? "frames" : "styles";
  const parts = cells ?? (key && furnitureCells(key, images[0]));
  if (!parts || parts.length < 2) return;
  const w = Math.max(...parts.map((c) => c[2])),
    h = Math.max(...parts.map((c) => c[3]));
  const separation = images.length === 2 ? 4 : 0;
  // Widen a tall sheet if the compact layout would shrink native pixels.
  const maxRows = Math.floor((imageEdge + 12) / (h * images.length + separation + 12));
  if (!maxRows) return;
  const compact = Math.min(Math.floor(512 / w), Math.ceil(parts.length / 2));
  const columns = Math.max(compact, Math.ceil(parts.length / maxRows));
  const rows = Math.ceil(parts.length / columns);
  const gaps = rows * separation + (rows - 1) * 12;
  const scale = previewScale(columns * w, rows * h * images.length, imageEdge, imageEdge - gaps);
  if (scale < 1) return;
  const rowHeight = h * scale * images.length + separation + 12;
  const canvas = newImage(columns * w * scale, rows * rowHeight - 12);
  parts.forEach((cell, i) => {
    const x = (i % columns) * w * scale,
      y = Math.floor(i / columns) * rowHeight;
    images.forEach((image, side) => {
      blitNearest(canvas, cropPixels(image, cell), x, y + side * (h * scale + separation), scale);
    });
  });
  return {
    wrap: { count: parts.length, columns, unit },
    scale,
    previewWidth: canvas.width,
    previewHeight: canvas.height,
    imagePreview: encodePng(canvas),
  };
}
