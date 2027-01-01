import { animationMargins, animationPreview } from "./art-context.ts";
import { loopApng, withAnimationPreview } from "./art-apng.ts";
import { basename, dirname, extname, join, relative, sep } from "node:path";
import { renderArtCard } from "../../tools/art-card/render.ts";
import {
  MAX_IMAGE_PIXELS,
  checkDimensions,
  encodePng,
  type PngImage,
} from "./art-png.ts";
import {
  checkedPath,
  getPalette,
  modFile,
  publishArtwork,
} from "./art-tool-files.ts";
import { CHARACTER_COLORS, styleFrames } from "./art-unfake.ts";
import { decodeBattleVideo, findVideoDecoder } from "./battle-video-decode.ts";
import { pixelateCanvas, playerSprite } from "./first-frame.ts";
import { loadItemStage } from "./item-stage.ts";
import {
  blitNearest,
  fitImage,
  isMagentaBackground,
  newImage,
  trimAnimation,
  validateChromaKey,
} from "./static-art.ts";

type Options = {
  source: string;
  out: string;
  frames?: number | number[];
  size?: number[];
  trim?: boolean;
  duration?: number;
  block?: number;
  palette?: string | string[];
  chromaKey?: string;
};

// Median corner colors avoid a single wing, blade or effect at the edge.
function background({ rgba, width, height }: PngImage) {
  const corners = [0, width - 1, width * (height - 1), width * height - 1];
  const rgb = [0, 1, 2].map(
    (c) => corners.map((i) => rgba[i * 4 + c]).sort((a, b) => a - b)[1],
  );
  return "#" + Buffer.from(rgb).toString("hex");
}

function keyFrame(frame: PngImage, key: string) {
  const { isBackground } = validateChromaKey(key, []);
  const p = frame.rgba;
  const [red, green, blue] = Buffer.from(key.slice(1), "hex");
  const pink = red > 200 && blue > 200 && green < 55;
  const greenscreen = green > 200 && red < 55 && blue < 55;
  for (let i = 0; i < p.length; i += 4) {
    const r = p[i],
      g = p[i + 1],
      b = p[i + 2];
    if (
      isBackground([r, g, b]) ||
      (pink && isMagentaBackground([r, g, b])) ||
      (greenscreen && g > Math.max(r, b) + 12)
    ) {
      p.fill(0, i, i + 4);
    } else if (pink) {
      const spill = Math.min(r, b) - g;
      if (spill > 25) {
        p[i] -= spill - 12;
        p[i + 2] -= spill - 12;
      }
    } else if (greenscreen) p[i + 1] = Math.min(g, Math.max(r, b));
  }
}

export async function processVideo(
  root: string,
  mod: string,
  p: Options,
  signal?: AbortSignal,
) {
  const source = modFile(root, mod, p.source, ".mp4"),
    out = modFile(root, mod, p.out, ".png");
  if (!checkedPath(root, source, "file")) throw Error("INPUT_NOT_FOUND");
  const [canvasWidth, canvasHeight] = p.size ?? [64, 64],
    block = p.block ?? 2;
  if (
    !Number.isSafeInteger(block) ||
    block < 1 ||
    block > Math.min(canvasWidth, canvasHeight)
  )
    throw Error("INVALID_BLOCK");
  const count = Array.isArray(p.frames) ? p.frames.length : (p.frames ?? 8);
  if (!Number.isSafeInteger(count) || count < 1) throw Error("INVALID_FRAMES");
  checkDimensions(canvasWidth, canvasHeight * count);
  const { frames, sampledFrames, first } = await decodeBattleVideo(
    await findVideoDecoder(signal),
    source,
    signal,
    p.frames ?? 8,
    "animation",
  );
  const ticksPerFrame = Math.max(
    1,
    Math.round(((p.duration ?? 0.8) * 60) / frames.length),
  );
  const duration = (ticksPerFrame * frames.length) / 60;
  const key = p.chromaKey ?? background(first);
  const unique = [...new Set(frames)];
  const thumbSize = Math.min(
    144,
    Math.floor(Math.sqrt(MAX_IMAGE_PIXELS / frames.length)),
  );
  const sourcePreview = newImage(thumbSize, thumbSize * frames.length);
  frames.forEach((f, i) =>
    blitNearest(
      sourcePreview,
      fitImage(f, thumbSize, thumbSize),
      0,
      i * thumbSize,
      1,
    ),
  );
  for (const f of unique) keyFrame(f, key);
  const scaled = new Map<PngImage, PngImage>();
  for (const frame of unique) {
    const game = newImage(canvasWidth, canvasHeight);
    await pixelateCanvas(frame, game, block, signal);
    scaled.set(frame, game);
  }
  await styleFrames(
    [...scaled.values()],
    block,
    signal,
    getPalette(root, mod, p.palette) ?? CHARACTER_COLORS,
  );
  const trim = p.trim ?? true;
  if (trim) {
    const cropped = trimAnimation([...scaled.values()], block);
    unique.forEach((frame, i) => scaled.set(frame, cropped[i]));
  }
  const finished = frames.map(f => scaled.get(f)!);
  const { width, height } = finished[0];
  const margins = animationMargins(finished);
  const sheet = newImage(width, height * finished.length);
  finished.forEach((image, i) => blitNearest(sheet, image, 0, i * height, 1));
  const png = encodePng(sheet);
  const preview = join(mod, ".preview");
  const cardDir = out.startsWith(preview + sep) ? dirname(out) : preview;
  const href = relative(cardDir, source)
    .split(sep)
    .map(encodeURIComponent)
    .join("/");
  const stage = await loadItemStage(root, mod, signal);
  const html = renderArtCard(
    basename(out, extname(out)),
    undefined,
    png,
    1,
    undefined,
    undefined,
    {
      source: href,
      width,
      height,
      indices: sampledFrames,
      untrimmed: !trim,
      bottomMargin: trim ? margins.range : undefined,
      baseline: margins.baseline,
      stage,
      ticksPerFrame,
      duration,
      player: playerSprite(stage),
      sourcePreview: encodePng(sourcePreview),
    },
  );
  signal?.throwIfAborted();
  const result = {
    ok: true,
    trim,
    artPreview: animationPreview(finished, true, trim ? margins.caption : ""),
    ...publishArtwork(root, mod, out, png, html),
    width,
    height,
    frames: sampledFrames,
    ticksPerFrame,
    duration,
    chromaKey: key,
  };
  return finished.length > 1
    ? withAnimationPreview(root, result, () => loopApng(finished, duration))
    : result;
}
