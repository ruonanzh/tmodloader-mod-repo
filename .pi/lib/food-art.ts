import { itemPreview } from "./art-context.ts";
import { basename, extname } from "node:path";
import { renderArtCard } from "../../tools/art-card/render.ts";
import { runAssetWorker } from "./asset-worker.ts";
import { readArtReference } from "./art-tool-files.ts";
import { decodePng, encodePng } from "./art-png.ts";
import { styleFrames } from "./art-unfake.ts";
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
  if (!palette) {
    const stride = sheet.width * 4;
    const rows = cells.map(([, y, width, height]) => ({
      width,
      height,
      rgba: sheet.rgba.subarray(y * stride, (y + height) * stride),
    }));
    await styleFrames(rows, 2, signal);
  }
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
  const stage = await loadItemStage(root, mod, signal, "food");
  const scenes = stage
    ? composeItemScenes(stage, image, image, { held: true }, table)
    : null;
  const html = renderArtCard(
    basename(name, extname(name)),
    undefined,
    png,
    4,
    { views },
    scenes,
  );
  return {
    html,
    artPreview: itemPreview(
      scenes,
      png,
      views.map((v) => v.strip),
    ),
  };
}
