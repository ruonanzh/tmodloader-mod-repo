import { readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { checkDimensions, encodePng, type PngSize } from "../../.pi/lib/art-png.ts";

function encodePreview(dir: string, name: string, size: PngSize | undefined) {
  if (!size) throw new Error(`Missing ${name} preview dimensions`);
  const { width, height } = size;
  try {
    checkDimensions(width, height);
  } catch (error) {
    throw new Error(`Invalid ${name} preview dimensions ${width}x${height}`, { cause: error });
  }
  const rawPath = join(dir, name + ".rgba");
  const rgba = readFileSync(rawPath);
  if (rgba.length !== width * height * 4)
    throw new Error(`Invalid ${name} preview RGBA length ${rgba.length} for ${width}x${height}`);
  return { rawPath, pngPath: join(dir, name + ".png"), png: encodePng({ width, height, rgba }) };
}

export function renderPreview(dir: string): void {
  const { preview, spawnPreview }: { preview?: PngSize; spawnPreview?: PngSize } =
    JSON.parse(readFileSync(join(dir, "survey.json"), "utf8"));
  const images = [encodePreview(dir, "map", preview)];
  if (spawnPreview !== undefined) images.push(encodePreview(dir, "spawn", spawnPreview));
  for (const { pngPath, png } of images) writeFileSync(pngPath, png);
  for (const { rawPath } of images) rmSync(rawPath);
}
