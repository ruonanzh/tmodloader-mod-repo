import { decodePng, encodePng, type PngImage } from "./art-png.ts";
import { newImage, cropPixels } from "./static-art.ts";
import { paste } from "./static-pose-tool.ts";
import { vanillaTexture } from "./art-tool-files.ts";

// Frame indices in the 13-column sheet. Rows 0–15 use the four neighbor bits.
// Fully surrounded cells can use four more styles. Columns follow wallLargeFrames = 2.
const frames = [
  [48, 49, 50, 84],
  [45, 46, 47, 82],
  [12, 25, 38, 77],
  [53, 55, 57, 81],
  [9, 22, 35, 74],
  [52, 54, 56, 80],
  [58, 59, 60, 83],
  [27, 28, 29, 68],
  [6, 7, 8, 71],
  [5, 18, 31, 70],
  [40, 42, 44, 79],
  [4, 17, 30, 69],
  [39, 41, 43, 78],
  [0, 13, 26, 65],
  [1, 2, 3, 66],
  [14, 15, 16, 67],
  [19, 20, 21, 72],
  [32, 33, 34, 73],
  [10, 23, 36, 75],
  [11, 24, 37, 76],
];
const center = [
  [2, 0, 0],
  [0, 1, 4],
  [0, 3, 0],
];
const column = (frame: number) => (frame % 13) * 36;
const row = (frame: number) => Math.floor(frame / 13) * 36;

export async function loadWall(
  root: string,
  mod: string,
  signal?: AbortSignal,
) {
  const gray = decodePng(
    await vanillaTexture(root, mod, "Images/Wall_5", signal),
  );
  const patch = newImage(32, 32);
  for (let x = 0; x < 2; x++)
    for (let y = 0; y < 2; y++) {
      const frame = frames[15 + center[x][y]][(x + 2 * y) % 3];
      paste(
        patch,
        [x * 16, y * 16, 16, 16],
        cropPixels(gray, [column(frame) + 8, row(frame) + 8, 16, 16]),
      );
    }
  return {
    source: await vanillaTexture(root, mod, "Images/Wall_224", signal),
    sample: encodePng(patch),
  };
}

export function wallSheet(mask: PngImage, material: PngImage) {
  if (mask.width !== 468 || mask.height !== 252) throw Error("INVALID_LAYOUT");
  const pixel = (i: number) => material.rgba.readUInt32BE(i * 4);
  const brightness = (c: number) =>
    0.21 * (c >>> 24) + 0.72 * ((c >>> 16) & 255) + 0.07 * ((c >>> 8) & 255);
  // Use the dark end of the material palette without letting one black speck set the edge.
  const edge = Array.from({ length: 256 }, (_, i) => pixel(i)).sort(
    (a, b) => brightness(a) - brightness(b),
  )[6];
  const sheet = newImage(468, 252);
  for (const variants of frames)
    variants.forEach((frame, k) => {
      const x = column(frame),
        y = row(frame);
      for (let j = 0; j < 32; j++)
        for (let i = 0; i < 32; i++) {
          const offset = ((y + j) * sheet.width + x + i) * 4,
            alpha = mask.rgba[offset + 3];
          if (!alpha) continue;
          // A 32 px frame extends 8 px beyond the 16 px cell in each direction.
          const u = (8 * (k % 2) + (i >> 1) + 12) % 16,
            v = (8 * (k >> 1) + (j >> 1) + 12) % 16;
          const color =
            i < 2 || j < 2 || i >= 30 || j >= 30 ? edge : pixel(v * 16 + u);
          sheet.rgba.writeUInt32BE(color, offset);
          sheet.rgba[offset + 3] = alpha;
        }
    });
  return sheet;
}

export function wallIcon(sheet: PngImage) {
  const frame = frames[0][0];
  return encodePng(cropPixels(sheet, [column(frame), row(frame), 32, 32]));
}

export function wallViews(sheet: PngImage) {
  if (sheet.width !== 468 || sheet.height !== 252)
    throw Error("INVALID_LAYOUT");
  function scene(height: number, filled: (x: number, y: number) => boolean) {
    const a = newImage(208, height * 16 + 16);
    const has = (x: number, y: number) =>
      x >= 0 && x < 12 && y >= 0 && y < height && filled(x, y);
    for (let x = 0; x < 12; x++)
      for (let y = 0; y < height; y++) {
        if (!has(x, y)) continue;
        let shape =
          (has(x, y - 1) ? 1 : 0) |
          (has(x - 1, y) ? 2 : 0) |
          (has(x + 1, y) ? 4 : 0) |
          (has(x, y + 1) ? 8 : 0);
        if (shape === 15) shape += center[x % 3][y % 3];
        const frame = frames[shape][(x % 2) + 2 * (y % 2)];
        for (let j = 0; j < 32; j++)
          for (let i = 0; i < 32; i++) {
            const pos =
              ((row(frame) + j) * sheet.width + column(frame) + i) * 4;
            if (sheet.rgba[pos + 3])
              a.rgba.writeUInt32BE(
                sheet.rgba.readUInt32BE(pos),
                ((y * 16 + j) * a.width + x * 16 + i) * 4,
              );
          }
      }
    return encodePng(a);
  }
  return {
    wall: true,
    surface: scene(9, () => true),
    dirt: scene(9, (x, y) => x < 4 || x >= 8 || y < 3 || y >= 6),
    shapes: scene(11, (x, y) =>
      y === 0
        ? x === 1 || x >= 3
        : y >= 3 + Math.max(0, Math.abs(x - 6) - 2) &&
          (Math.abs(x - 6) >= 2 || y < 7),
    ),
  };
}
