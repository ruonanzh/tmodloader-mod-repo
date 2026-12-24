import { basename, extname } from "node:path";
import { renderArtCard } from "../../tools/art-card/render.ts";
import { runAssetWorker } from "./asset-worker.ts";
import { readArtReference } from "./art-tool-files.ts";
import { decodePng, encodePng, type PngImage } from "./art-png.ts";
import { unfakePixels } from "./art-unfake.ts";
import { layout } from "./art-layout.ts";
import { cut, inspectFrame } from "./battle-art.ts";
import { newImage, processStatic } from "./static-art.ts";
import { paste } from "./static-pose-tool.ts";
import { loadItemStage } from "./item-stage.ts";
import { composeItemScenes } from "./item-scenes.ts";

export async function foodReference(
  root: string,
  mod: string,
  signal?: AbortSignal,
) {
  const { item } = await runAssetWorker<{ item?: { png?: string } }>(
    {
      cwd: root,
      params: { action: "extract", source: "vanilla", key: "Images/Item_4032" },
    },
    signal,
  );
  if (!item?.png) throw Error("INPUT_NOT_FOUND");
  const sheet = decodePng(readArtReference(root, mod, item.png));
  return encodePng(cut(sheet, [0, 0, sheet.width, sheet.height / 3 - 2]));
}

function foodLayout(width: number, height: number) {
  return {
    ...layout("item_sheet", { template: "food" }, width, height),
    template: "food",
  };
}

// Keep one sample per visible 2x2 block. All three rows share one palette.
async function styleFood(sheet: PngImage, signal?: AbortSignal) {
  const { width, height, rgba } = sheet;
  const stride = width * 4;
  const rowHeight = height / 3;
  const offsets: number[] = [];
  const samples: Buffer[] = [];
  for (let y = 0; y < height; y += 2) {
    for (let x = 0; x < width; x += 2) {
      const i = y * stride + 4 * x;
      const alpha = i + 3;
      if (!rgba[alpha]) continue;
      const color = Buffer.from(rgba.subarray(i, i + 4));
      const edge =
        x === 0 ||
        x + 2 === width ||
        y % rowHeight === 0 ||
        (y + 2) % rowHeight === 0 ||
        !rgba[alpha - 8] ||
        !rgba[alpha + 8] ||
        !rgba[alpha - 2 * stride] ||
        !rgba[alpha + 2 * stride];
      if (edge)
        for (let c = 0; c < 3; c++) color[c] = Math.round(color[c] * 0.52);
      offsets.push(i);
      samples.push(color);
    }
  }
  if (!samples.length) return;
  const reduced = await unfakePixels(
    { width: samples.length, height: 1, rgba: Buffer.concat(samples) },
    1,
    24,
    signal,
  );
  for (const [index, i] of offsets.entries()) {
    const color = reduced.rgba.subarray(index * 4, index * 4 + 4);
    rgba.fill(color, i, i + 8);
    rgba.fill(color, i + stride, i + stride + 8);
  }
}

export async function foodSheet(
  raw: Buffer,
  palette?: string[],
  chromaKey?: string,
  signal?: AbortSignal,
) {
  // Sample the same raw subject at both sizes. Keep the two bottom rows of the icon clear.
  async function fit(size: number) {
    const target = newImage(size, size);
    target.rgba.fill(255);
    const { png } = await processStatic(
      encodePng(target),
      raw,
      {
        block: 2,
        fitSubject: true,
        palette,
        chromaKey,
      },
      signal,
    );
    return decodePng(png);
  }
  const sheet = newImage(40, 126);
  const { cells } = foodLayout(sheet.width, sheet.height);
  const icon = await fit(40);
  const held = await fit(20);
  paste(sheet, cells[0], icon, [0, 0], false, true);
  paste(sheet, cells[1], held, [10, 10], false, true);
  const bounds = inspectFrame(held).bounds;
  if (bounds) {
    const plate = cut(held, [bounds[0], bounds[1], bounds[2], bounds[3]]);
    // Keep four pixels below the plated food and align to the two-pixel grid.
    const x = 2 * Math.floor((40 - plate.width) / 4);
    paste(sheet, cells[2], plate, [x, 38 - plate.height], false, true);
  }
  if (!palette) await styleFood(sheet, signal);
  return encodePng(sheet);
}

export async function foodCard(
  root: string,
  mod: string,
  name: string,
  png: Buffer,
  signal?: AbortSignal,
) {
  const image = decodePng(png);
  const table = foodLayout(image.width, image.height);
  const views = table.cells.map((cell, i) => ({
    name: ["Inventory and world", "Held", "Plated"][i],
    strip: encodePng(cut(image, cell)),
  }));
  const stage = await loadItemStage(root, mod, signal, true);
  const scenes = stage
    ? composeItemScenes(stage, image, image, { held: true }, table)
    : null;
  return renderArtCard(
    basename(name, extname(name)),
    undefined,
    png,
    4,
    { views },
    scenes,
  );
}
