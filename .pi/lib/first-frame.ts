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
import { styleFrames, unfakePixels } from "./art-unfake.ts";
import { loadItemStage } from "./item-stage.ts";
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

const sizes = { compact: 75, standard: 60, wide: 45 };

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
  if (params.size) return staticTarget(params.size);
  const { width, height } = reference
    ? readPngSize(reference)
    : { width: 64, height: 64 };
  return staticTarget([width, height]);
}

// Unfake uses an unordered map to pick a dominant color. Resolve tied
// winning colors in source order so changing the video framing is repeatable.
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
  const stage = await loadItemStage(root, mod, signal);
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
  const framing = params.framing ?? "standard";
  const target = firstFrameTarget(params, reference);
  const block = params.block ?? 2;
  const game = decodePng(target);
  if (
    !Number.isSafeInteger(block) ||
    block < 1 ||
    block > Math.min(game.width, game.height)
  )
    throw Error("INVALID_BLOCK");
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
  const frames = [];
  for (const [name, percent] of Object.entries(sizes)) {
    signal?.throwIfAborted();
    const scaled = fitImage(
      subject,
      Math.round((canvasWidth * percent) / 100),
      Math.round((canvasHeight * percent) / 100),
    );
    const video = newImage(canvasWidth, canvasHeight);
    const bounds = subjectBounds([scaled]);
    const [, , width, height] = bounds;
    const x = Math.floor((canvasWidth - width) / 2);
    const y = Math.floor((canvasHeight - height) / 2);
    blitNearest(video, cropPixels(scaled, bounds), x, y, 1);
    const pose = newImage(game.width, game.height);
    await pixelateCanvas(video, pose, block, signal);
    await styleFrames([pose], block, signal, palette ?? null);
    const fill = Number.parseInt(key.slice(1), 16) * 256 + 255;
    for (let i = 0; i < video.rgba.length; i += 4)
      if (!video.rgba[i + 3]) video.rgba.writeUInt32BE(fill, i);
    frames.push({
      name,
      percent,
      x,
      y,
      width,
      height,
      png: encodePng(video),
      game: encodePng(pose),
    });
  }
  const selected = frames.find((f) => f.name === framing)!;
  const png = selected.game;
  const player = await playerPreview(root, mod, signal);
  signal?.throwIfAborted();
  const name = basename(out, extname(out));
  const html = renderArtCard(name, reference, png, 1, undefined, undefined, {
    frames,
    framing,
    raw,
    player,
    subject: encodePng(subject),
    key,
    block,
  });
  const firstFrame = selected.png;
  return {
    ok: true,
    ...publishArtwork(root, mod, out, png, html, undefined, {
      firstFrame,
      raw,
    }),
    width: game.width,
    height: game.height,
    canvasWidth,
    canvasHeight,
    framing,
    percent: sizes[framing],
    chromaKey: key,
  };
}
