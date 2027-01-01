// Adapted from Terraria's offline PNG previews. A style reference is not a layout.
import { readFileSync } from "node:fs";
import { extractedKey, readAssetFrames } from "./asset-frames.ts";
import { coordinateGrid, frameRow, imageEdge, imagePair, previewScale } from "./art-context.ts";
import { decodePng, encodePng, type PngImage } from "./art-png.ts";
import { vanillaTexture } from "./art-tool-files.ts";
import { outlineFrame, outlinePng } from "./art-unfake.ts";
import { wrapSheet } from "./art-wrap.ts";
import {
  cropPixels,
  gridWarning,
  pixelateFrame,
  pixelatePng,
  pixelGrid,
  resizeNearest,
  type ArtCrop,
} from "./static-art.ts";
import { paste } from "./static-pose-tool.ts";

const mismatch = "SHEET_LAYOUT_MISMATCH: Use a matching layout or supply frames for a vertical sheet.";
const badCount = "INVALID_FRAME_COUNT: Supply a positive integer that divides the sheet height.";

function rowsFor(root: string, image: PngImage, key?: string, frames?: number, type?: string) {
  const { width, height } = image;
  const indexed = key && frames === undefined ? readAssetFrames(root).get(key)?.layout : undefined;
  let food = type === "food";
  let count = frames;
  let gap = food || type === "animated_item" ? 2 : 0;
  if (indexed) {
    const { frameCount, frameWidth, frameHeight, strideY } = indexed;
    if (width !== frameWidth || height !== frameCount * strideY) return { mismatch: true };
    count = frameCount;
    gap = strideY - frameHeight;
    const item = key?.match(/^Images\/Item_(\d+)$/);
    if (item && count === 3)
      food = readFileSync(new URL("../../docs/game-data/foods.tsv", import.meta.url), "utf8").includes(
        "\n" + item[1] + "\t",
      );
  } else if (food && !key) {
    count ??= 3;
    if (count !== 3) throw Error(mismatch);
  }
  if (count === undefined) return {};
  if (!Number.isSafeInteger(count) || count <= 0 || height % count) throw Error(badCount);
  const stride = height / count;
  if (stride <= gap) throw Error(mismatch);
  // Preserve the full rows for a sheet preview. Only process visible samples.
  const rows = Array.from({ length: count }, (_, i): ArtCrop => [0, i * stride, width, stride]);
  const cells = gap
    ? rows.map(([x, y, w, h], i): ArtCrop => [x, y, w, food && i > 0 ? h : h - gap])
    : rows;
  return { rows, cells };
}

export async function finishPng(
  root: string,
  bytes: Buffer,
  input: {
    action: string;
    outline?: "adaptive" | "uniform";
    type?: string;
    frames?: number | number[];
    key?: string;
  },
  signal?: AbortSignal,
) {
  const { key, type, frames } = input;
  const outline = input.action === "outline";
  if (!key && frames === undefined && type !== "food")
    return outline ? outlinePng(bytes, input.outline) : pixelatePng(bytes, signal);
  if (Array.isArray(frames)) throw Error(badCount);
  const image = decodePng(bytes);
  const { cells } = rowsFor(root, image, key, frames, type);
  if (!cells) throw Error(mismatch);
  for (const rect of cells) {
    signal?.throwIfAborted();
    const sample = cropPixels(image, rect);
    if (!outline && !pixelGrid(sample).mixed) continue;
    paste(
      image,
      rect,
      outline ? outlineFrame(sample, input.outline) : await pixelateFrame(sample, signal),
    );
  }
  return encodePng(image);
}

function reviewGrid(path: string, image: PngImage, original?: PngImage, cells?: ArtCrop[]) {
  let visible = false,
    mixed = false,
    irregular = false;
  const notes: string[] = [];
  for (const cell of cells ?? [undefined]) {
    const sample = cell ? cropPixels(image, cell) : image;
    const check = pixelGrid(sample);
    if (check.visible || check.mixed) visible = true;
    const native =
      original === image ? check : original && pixelGrid(cell ? cropPixels(original, cell) : original);
    if (native?.mixed) irregular = true;
    if (check.mixed) {
      mixed = true;
      if (!native?.mixed)
        return {
          gridWarning: gridWarning(path, !!native?.visible),
          notes,
          block: native?.visible ? 2 : 1,
        };
    }
  }
  if (!visible) notes.push("NOTE: This PNG has no visible pixels.");
  else if (irregular) notes.push("NOTE: The original does not use a uniform 2 × 2 grid.");
  return {
    notes,
    consistentGrid: visible && !mixed && !irregular,
    block: visible && !mixed && !irregular ? 2 : 1,
  };
}

export async function previewImage(
  root: string,
  mod: () => string,
  path: string,
  bytes: Buffer,
  image: PngImage,
  input: { key?: string; compareKey?: string; frames?: number; frame?: number; grid?: boolean },
  signal?: AbortSignal,
) {
  const { width, height } = image;
  const cached = extractedKey(root, path);
  const key = input.frames === undefined ? (input.key ?? cached) : undefined;
  const layout = rowsFor(root, image, key, input.frames);
  const compareKey = input.grid ? undefined : input.compareKey;
  async function read(name?: string) {
    if (!name) return;
    if (name === cached) return image;
    try {
      return decodePng(await vanillaTexture(root, mod, name, signal));
    } catch (error) {
      signal?.throwIfAborted();
      if (!(error instanceof Error) || error.message !== "INPUT_NOT_FOUND") throw error;
    }
  }
  const native = layout.mismatch ? undefined : await read(key);
  const matches = (p?: PngImage) => p?.width === width && p.height === height;
  const invalid = layout.mismatch || (native && !matches(native));
  const comparison = compareKey === key ? native : await read(compareKey);
  const cells = invalid ? undefined : layout.cells;
  let rect: ArtCrop | undefined;
  if (input.frame !== undefined) {
    if (!cells)
      throw Error("FRAME_LAYOUT_REQUIRED: Supply a matching key or the frame count of a vertical sheet.");
    rect = cells[input.frame];
    if (!rect) throw Error(`INVALID_FRAME: Choose a frame index from 0 to ${cells.length - 1}.`);
  }
  const sample = rect ? cropPixels(image, rect) : image;
  const original = invalid || !native ? undefined : rect ? cropPixels(native, rect) : native;
  const review = reviewGrid(path, sample, original, rect ? undefined : cells);
  if (invalid) review.notes.push("NOTE: The layout does not match the input. Showing the complete PNG.");
  if (rect || input.grid) {
    const before = rect && comparison && matches(comparison) ? cropPixels(comparison, rect) : undefined;
    if (compareKey && !before)
      review.notes.push("NOTE: The comparison frame is unavailable. Showing the input frame only.");
    const block = sample.width % 2 || sample.height % 2 ? 1 : review.block;
    const { canvas, scale, ...grid } = input.grid
      ? coordinateGrid(sample, block)
      : frameRow(before ? [before, sample] : [sample], imageEdge, imageEdge);
    return {
      ...review,
      ...grid,
      rect,
      frame: input.frame,
      compareKey: before && compareKey,
      previewWidth: canvas.width,
      previewHeight: canvas.height,
      scale,
      imagePreview: encodePng(canvas),
    };
  }
  const wrap = invalid
    ? undefined
    : wrapSheet(comparison ? [comparison, image] : [image], layout.rows, key);
  if (comparison)
    return {
      ...review,
      ...(wrap ?? imagePair(comparison, image, true)),
      compareKey,
      comparisonWidth: comparison.width,
      comparisonHeight: comparison.height,
    };
  if (compareKey) review.notes.push("NOTE: Vanilla texture unavailable. Showing the input PNG only.");
  if (wrap) return { ...review, ...wrap };
  const scale = previewScale(width, height, imageEdge);
  const previewWidth = Math.max(1, Math.round(width * scale)),
    previewHeight = Math.max(1, Math.round(height * scale));
  return {
    ...review,
    scale,
    previewWidth,
    previewHeight,
    imagePreview: scale === 1 ? bytes : encodePng(resizeNearest(image, previewWidth, previewHeight)),
  };
}
