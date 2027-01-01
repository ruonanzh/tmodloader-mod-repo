import { existsSync, lstatSync, readFileSync } from "node:fs";
import { basename, dirname, join, resolve } from "node:path";
import { assetCacheDir } from "./asset-worker.ts";

type IndexedFrame = {
  rect: [number, number, number, number];
  layout?: {
    frameCount: number;
    frameWidth: number;
    frameHeight: number;
    strideY: number;
  };
};

export function readAssetFrames(cwd: string) {
  const frames = new Map<string, IndexedFrame>();
  const file = join(cwd, "docs/game-data/asset-frames.tsv");
  if (!existsSync(file)) return frames;
  for (const line of readFileSync(file, "utf8")
    .trimEnd()
    .split(/\r?\n/)
    .slice(1)) {
    const [key, x, y, w, h, count, width, height, stride] = line.split("\t");
    const frame: IndexedFrame = { rect: [+x, +y, +w, +h] };
    // Older tables and representative-only rows have no vertical layout.
    if (+count > 1 && +width > 0 && +height > 0 && +stride >= +height)
      frame.layout = {
        frameCount: +count,
        frameWidth: +width,
        frameHeight: +height,
        strideY: +stride,
      };
    frames.set(key, frame);
  }
  return frames;
}

export function extractedKey(cwd: string, path: string): string | undefined {
  const file = resolve(cwd, path);
  if (dirname(file) !== resolve(assetCacheDir(cwd))) return;
  const stem = basename(file).match(/^(.+)_[a-f0-9]{8}\.png$/)?.[1];
  if (!stem) return;
  const sidecar = file.slice(0, -4) + ".json";
  if (lstatSync(sidecar, { throwIfNoEntry: false })?.isFile()) {
    try {
      const meta = JSON.parse(readFileSync(sidecar, "utf8"));
      if (typeof meta.key === "string")
        return meta.source === "vanilla" ? meta.key : undefined;
    } catch {
      return;
    }
  }
  // Legacy cache names contain a basename and an optional English label.
  const tile = /^(Tiles_\d+)(?:_[a-zA-Z0-9]+)?$/.exec(stem);
  if (tile) return "Images/" + tile[1];
  let found: string | undefined;
  for (const key of readAssetFrames(cwd).keys()) {
    const name = basename(key);
    if (stem !== name && !stem.startsWith(name + "_")) continue;
    if (found) return;
    found = key;
  }
  return found;
}
