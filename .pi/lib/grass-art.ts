import { readArtReference } from "./art-tool-files.ts";
import { runAssetWorker } from "./asset-worker.ts";
import { decodePng, encodePng, type PngImage } from "./art-png.ts";
import { newImage, cropPixels } from "./static-art.ts";
import { paste } from "./static-pose-tool.ts";
import { unfakePixels } from "./art-unfake.ts";

export async function loadGrass(
  root: string,
  mod: string,
  signal?: AbortSignal,
) {
  async function texture(key: string) {
    const { item } = await runAssetWorker<{ item?: { png?: string } }>(
      { cwd: root, params: { action: "extract", source: "vanilla", key } },
      signal,
    );
    if (!item?.png) throw Error("INPUT_NOT_FOUND");
    return decodePng(readArtReference(root, mod, item.png));
  }
  // Only the first page of Tiles_2 holds the colored grass frames.
  const base = cropPixels(await texture("Images/Tiles_2"), [0, 0, 288, 396]);
  return {
    source: encodePng(base),
    sample: grassReference(base, await texture("Images/Tiles_0")),
  };
}

export function grassReference(base: PngImage, dirt: PngImage) {
  const strip = newImage(64, 32);
  for (const [i, frame] of [1, 2, 3, 2].entries()) {
    paste(
      strip,
      [i * 16, 8, 16, 16],
      cropPixels(base, [frame * 18, 0, 16, 16]),
    );
    paste(
      strip,
      [i * 16, 24, 16, 8],
      cropPixels(dirt, [frame * 18, 18, 16, 8]),
    );
  }
  return encodePng(strip);
}

const edge = 0x03200bff;
const blades = new Set([0x1cd85eff, 0x1e9648ff, 0x0d6524ff]);

function median(values: number[]) {
  values.sort((a, b) => a - b);
  const mid = values.length >> 1;
  return values.length % 2
    ? values[mid]
    : Math.round((values[mid - 1] + values[mid]) / 2);
}

// Sample the first solid pixel in each column of the generated strip.
export async function grassSheet(
  base: PngImage,
  raw: PngImage,
  palette?: string[],
  signal?: AbortSignal,
) {
  const sample = (x: number, y: number) => {
    const u = Math.floor(((x + 0.5) * raw.width) / 96);
    const v = Math.floor(((y + 0.5) * raw.height) / 48);
    return raw.rgba.readUInt32BE((v * raw.width + u) * 4);
  };
  const border: number[] = [];
  for (let x = 0; x < 96; x++) {
    for (let y = 0; y < 48; y++) {
      const c = sample(x, y);
      if ((c & 255) < 230) continue;
      border.push(c);
      break;
    }
  }
  // Eight logical rows inside the grass, away from the sky and dirt.
  const patch = newImage(32, 9);
  const outline = border.length
    ? Buffer.from(
        [24, 16, 8]
          .map((shift) => median(border.map((c) => (c >>> shift) & 255)))
          .concat(255),
      ).readUInt32BE()
    : edge;
  patch.rgba.writeUInt32BE(outline, 32 * 8 * 4);
  for (let x = 0; x < 32; x++) {
    for (let y = 0; y < 8; y++) {
      const c = sample(16 + ((x + 13) % 32), 18 + y);
      if ((c & 255) >= 100)
        patch.rgba.writeUInt32BE((c | 255) >>> 0, (y * 32 + x) * 4);
    }
  }
  const colors = palette
    ? await unfakePixels(patch, 1, palette, signal)
    : patch;
  const sheet = newImage(1152, 1584);
  for (let y = 0; y < sheet.height; y++)
    for (let x = 0; x < sheet.width; x++) {
      const c = base.rgba.readUInt32BE(
        ((y % 396) * base.width + (x % 288)) * 4,
      );
      let color = c;
      if (c === edge) color = colors.rgba.readUInt32BE(32 * 8 * 4);
      if (blades.has(c)) {
        const u = Math.floor(x / 288) * 8 + ((x % 18) >> 1),
          v = (y % 18) >> 1;
        color = colors.rgba.readUInt32BE((v * 32 + u) * 4) || outline;
      }
      sheet.rgba.writeUInt32BE(color, 4 * (y * sheet.width + x));
    }
  return sheet;
}
