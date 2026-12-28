import { bottomMargin, previewGrid } from "./art-context.ts";
import { basename, extname } from "node:path";
import { renderArtCard } from "../../tools/art-card/render.ts";
import { decodePng, encodePng, readPngSize, type PngImage } from "./art-png.ts";
import {
  artOutput,
  getPalette,
  modFile,
  publishArtwork,
  readArtReference,
  readRequired,
} from "./art-tool-files.ts";
import { CHARACTER_COLORS, styleFrames, unfakePixels } from "./art-unfake.ts";
import { loadItemStage, guideScene, type ItemStage } from "./item-stage.ts";
import {
  blitNearest,
  cropPixels,
  fitImage,
  isMagentaBackground,
  newImage,
  removeChromaKey,
  selectStaticChromaKey,
  staticTarget,
  subjectBounds,
} from "./static-art.ts";
import type { ArtParams } from "./static-art-tool.ts";

const subjectRatio = 0.45;

export function firstFrameCanvas(
  width: number,
  height: number,
): [number, number] {
  const multiple =
    width === height && 1024 % width === 0
      ? 1024 / width
      : Math.ceil(Math.sqrt(921600 / (width * height)));
  return [width * multiple, height * multiple];
}

export function firstFrameTarget(params: ArtParams, reference?: Buffer) {
  const fallback = reference
    ? readPngSize(reference)
    : { width: 64, height: 64 };
  const [width, height] = params.size ?? [fallback.width, fallback.height];
  const block = params.block ?? 2;
  if (
    !Number.isSafeInteger(block) ||
    block < 1 ||
    block > Math.min(width, height)
  )
    throw Error("INVALID_BLOCK");
  const expand = (n: number) => Math.ceil(n / (subjectRatio * block)) * block;
  return staticTarget([expand(width), expand(height)]);
}

// Unfake uses an unordered map to pick a dominant color. Resolve tied
// winning colors in source order so repeated exports are stable.
function stableColors(input: PngImage, reduced: PngImage, scale: number) {
  if (scale === 1) return;
  const counts = new Map<number, number>();
  for (let y = 0; y < reduced.height; y++)
    for (let x = 0; x < reduced.width; x++) {
      const i = 4 * (y * reduced.width + x);
      if (!reduced.rgba[i + 3]) {
        reduced.rgba.writeUInt32BE(0, i);
        continue;
      }
      counts.clear();
      let visible = 0;
      for (let row = 0; row < scale; row++) {
        const start = (y * scale + row) * input.width + x * scale;
        for (let j = start; j < start + scale; j++) {
          const color = input.rgba.readUInt32BE(4 * j);
          if (color & 255) {
            visible++;
            counts.set(color, (counts.get(color) ?? 0) + 1);
          }
        }
      }
      // Leave Unfake's mean fallback intact when there is no dominant color.
      const votes = counts.get(reduced.rgba.readUInt32BE(i));
      if (!votes || votes / visible < 0.15) continue;
      for (const [color, count] of counts) {
        if (count === votes) {
          reduced.rgba.writeUInt32BE(color, i);
          break;
        }
      }
    }
}

export async function playerPreview(
  root: string,
  mod: string,
  signal?: AbortSignal,
) {
  return playerSprite(await loadItemStage(root, mod, signal));
}

function playerSprite(stage?: ItemStage) {
  let player: Buffer | undefined;
  if (stage) {
    const sprite = stage.player;
    for (let i = 0; i < sprite.rgba.length; i += 4)
      if (sprite.rgba.readUInt32BE(i) === stage.world.rgba.readUInt32BE(i))
        sprite.rgba.fill(0, i, i + 4);
    player = encodePng(cropPixels(sprite, subjectBounds([sprite])));
  }
  return player;
}

// The canvas, including the empty space around a pose, is the coordinate system.
export async function pixelateCanvas(
  image: PngImage,
  game: PngImage,
  block: number,
  signal?: AbortSignal,
) {
  const cols = Math.floor(game.width / block),
    rows = Math.floor(game.height / block);
  const scale = Math.ceil(Math.max(image.width / cols, image.height / rows));
  const w = cols * scale,
    h = rows * scale;
  const input =
    image.width === w && image.height === h ? image : fitImage(image, w, h);
  const logical = await unfakePixels(input, scale, undefined, signal);
  stableColors(input, logical, scale);
  blitNearest(game, logical, 0, 0, block);
}

export async function finishFirstFrame(
  root: string,
  mod: string,
  params: ArtParams,
  signal?: AbortSignal,
) {
  return generateFirstFrame(
    root,
    mod,
    params,
    readRequired(root, modFile(root, mod, params.source!, ".png")),
    params.reference
      ? readArtReference(root, mod, params.reference)
      : undefined,
    getPalette(root, mod, params.palette),
    signal,
  );
}

export async function generateFirstFrame(
  root: string,
  mod: string,
  params: ArtParams,
  raw: Buffer,
  reference?: Buffer,
  palette?: string[],
  signal?: AbortSignal,
) {
  const out = artOutput(root, mod, { action: "process", out: params.out });
  if (!out) throw Error("INVALID_PATH");
  const target = firstFrameTarget(params, reference);
  const block = params.block ?? 2;
  const game = decodePng(target);
  const image = decodePng(raw);
  if (params.chromaKey) removeChromaKey(image, params.chromaKey, palette);
  // The approved video frame stays free of the game outline.
  const colors = new Set<string>(palette);
  let visible = false;
  for (let i = 0; i < image.rgba.length; i += 4) {
    const p = image.rgba;
    if (p[i + 3] < 128) {
      p.fill(0, i, i + 4);
      continue;
    }
    p[i + 3] = 255;
    visible = true;
    if (isMagentaBackground([p[i], p[i + 1], p[i + 2]])) colors.add("#ff00ff");
    if (p[i + 1] > 210 && p[i] < 50 && p[i + 2] < 50) colors.add("#00ff00");
  }
  if (!visible) throw Error("EMPTY_REFERENCE");
  const key = selectStaticChromaKey(colors.size ? [...colors] : undefined);
  const subject = cropPixels(image, subjectBounds([image]));
  const [canvasWidth, canvasHeight] = firstFrameCanvas(game.width, game.height);
  const scaled = fitImage(
    subject,
    Math.round(canvasWidth * subjectRatio),
    Math.round(canvasHeight * subjectRatio),
  );
  const video = newImage(canvasWidth, canvasHeight);
  const bounds = subjectBounds([scaled]);
  const x = Math.floor((canvasWidth - bounds[2]) / 2);
  const y = Math.floor((canvasHeight - bounds[3]) / 2);
  blitNearest(video, cropPixels(scaled, bounds), x, y, 1);
  await pixelateCanvas(video, game, block, signal);
  await styleFrames([game], block, signal, palette ?? CHARACTER_COLORS);
  const character = cropPixels(game, subjectBounds([game]));
  const png = encodePng(game);
  const transparent = encodePng(video);
  const fill = Number.parseInt(key.slice(1), 16) * 256 + 255;
  for (let i = 0; i < video.rgba.length; i += 4)
    if (!video.rgba[i + 3]) video.rgba.writeUInt32BE(fill, i);
  const firstFrame = encodePng(video);
  const stage = await loadItemStage(root, mod, signal, "guide");
  const player = playerSprite(stage);
  const scene = stage && guideScene(stage, character);
  const comparison = previewGrid([scene ?? character]);
  const scale = comparison.zoom + " zoom";
  const caption = scene
    ? "Image 2: Offline game preview at " +
      scale +
      ".\nLeft: The vanilla Guide NPC.\nRight: Your character.\nBoth use the same pixel scale.\nBoth sprites are aligned to the ground for this comparison.\nThe game frame keeps its transparent margins."
    : "Image 2: Finished character at " +
      scale +
      ". The Guide comparison is unavailable.";
  signal?.throwIfAborted();
  const name = basename(out, extname(out));
  const html = renderArtCard(name, reference, png, 1, undefined, undefined, {
    firstFrame,
    character: encodePng(character),
    raw,
    player,
    transparent,
    key,
    block,
  });
  return {
    ok: true,
    artPreview: [
      {
        caption:
          "Image 1: The original video first frame.\nCheck the design and space for movement.",
        image: firstFrame,
      },
      {
        caption: [caption, comparison.reduction].filter(Boolean).join("\n"),
        image: comparison.image,
      },
    ],
    ...publishArtwork(root, mod, out, png, html, undefined, {
      firstFrame,
      raw,
    }),
    width: game.width,
    height: game.height,
    canvasWidth,
    canvasHeight,
    characterWidth: character.width,
    characterHeight: character.height,
    bottomMargin: bottomMargin(game),
    chromaKey: key,
  };
}
