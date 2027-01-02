import { bottomMargin, furniturePreview, previewGrid } from "./art-context.ts";
import { readFileSync } from "node:fs";
import { basename, dirname, extname, join, resolve } from "node:path";
import { extractedKey } from "./asset-frames.ts";
import { previewImage } from "./art-image.ts";
import { overlay } from "./art-wear.ts";
import { guideScene, loadItemStage } from "./item-stage.ts";
import { furniturePlacements } from "./terrain-frames.ts";
import { Type } from "typebox";
import { renderArtCard } from "../../tools/art-card/render.ts";
import { decodePng, encodePng, type PngImage } from "./art-png.ts";
import { styleFrames } from "./art-unfake.ts";
import {
  artOutput,
  getPalette,
  modFile,
  portablePath,
  publishArtwork,
  withTilePreview,
  publishArtOutput,
  readArtReference,
  readChecked,
  readRequired,
} from "./art-tool-files.ts";
import { readGenerationReceipt } from "./paid-art-job.ts";
import {
  cropPixels,
  gridNotes,
  newImage,
  processStatic,
  removeChromaKey,
  staticTarget,
  subjectBounds,
} from "./static-art.ts";

export const furnitureParameters = {
  tileSize: Type.Optional(
    Type.Array(Type.Integer({ minimum: 1 }), {
      minItems: 2,
      maxItems: 2,
      description:
        "Required for furniture. Supply the width and height in world tiles. For offline finishing, the tool can reuse the saved tileSize.",
    }),
  ),
  states: Type.Optional(
    Type.Array(Type.String(), {
      description:
        "Describe each furniture state in display order. Leave this empty for a single static sprite.",
    }),
  ),
};
type Options = { tileSize?: number[]; states?: string[] };
export function furnitureLayout(p: Options) {
  if (
    p.tileSize?.length !== 2 ||
    !p.tileSize.every((n) => Number.isSafeInteger(n) && n > 0)
  )
    throw Error("INVALID_TILE_SIZE");
  const [width, height] = p.tileSize;
  const states = p.states?.length ? p.states : [""];
  const columns = Math.ceil(Math.sqrt(states.length));
  const rows = Math.ceil(states.length / columns);
  return { width, height, columns, rows, states };
}
type Layout = ReturnType<typeof furnitureLayout>;

export function stateLayout(columns: number, rows: number) {
  return `State layout: ${columns} column${columns === 1 ? "" : "s"} × ${rows} row${rows === 1 ? "" : "s"}`;
}

// Aim for one megapixel. Round up the short side in 64 px steps.
// Limit only the Ark canvas ratio, never the footprint in the game.
export function furnitureCanvas({
  width,
  height,
  columns,
  rows,
}: Layout): [number, number] {
  const w = width * columns,
    h = height * rows;
  const ratio = Math.min(16, Math.max(w, h) / Math.min(w, h));
  const short = Math.ceil(16 / Math.sqrt(ratio)) * 64;
  const [across, down] = w >= h ? [columns, rows] : [rows, columns];
  const shortSide = Math.ceil(short / down) * down;
  const longSide = Math.floor((shortSide * ratio) / across) * across;
  return w >= h ? [longSide, shortSide] : [shortSide, longSide];
}

export function furniturePrompt(
  { columns, rows, states }: Layout,
  hasReference: boolean,
) {
  const guidance = hasReference
    ? "\n\nMatch the viewing angle, pixel art style and shading of image 1."
    : "\n\nUse a front-facing 2D pixel art style for a side-scrolling game.";
  if (states.length === 1)
    return (
      guidance +
      "\n\nDraw one complete furniture sprite." +
      (states[0] ? " " + states[0] : "") +
      "\nUse a transparent background. No text, grid lines or scenery."
    );
  const descriptions = states.map(
    (state, i) =>
      `Row ${Math.floor(i / columns) + 1}, column ${(i % columns) + 1}: ${state}`,
  );
  if (states.length < columns * rows)
    descriptions.push("Leave unused cells transparent.");
  return (
    guidance +
    "\n\nCreate a " +
    columns +
    " × " +
    rows +
    " sprite sheet in equal cells.\n" +
    "Center each sprite at the same position within its cell.\n\n" +
    descriptions.join("\n") +
    "\n\nKeep the size, position, perspective and colors consistent.\nChange only the parts described in each state.\nUse a transparent background. No text, grid lines or scenery."
  );
}

// Each state starts on an 18 px boundary. Copy only the 16 visible pixels per tile.
function transfer(
  sheet: PngImage,
  frame: PngImage,
  layout: Layout,
  index: number,
  pack: boolean,
) {
  const { columns, width, height } = layout;
  const left = (index % columns) * width * 18,
    top = Math.floor(index / columns) * height * 18;
  for (let y = 0; y < frame.height; y++)
    for (let x = 0; x < width; x++) {
      const a =
        4 * ((top + y + 2 * Math.floor(y / 16)) * sheet.width + left + x * 18);
      const b = 4 * (y * frame.width + x * 16);
      if (pack) frame.rgba.copy(sheet.rgba, a, b, b + 64);
      else sheet.rgba.copy(frame.rgba, b, a, a + 64);
    }
}

function unpack(sheet: PngImage, layout: Layout) {
  const { width, height, columns, rows, states } = layout;
  if (
    sheet.width < width * columns * 18 - 2 ||
    sheet.height < height * rows * 18 - 2
  )
    throw Error("INVALID_LAYOUT");
  return states.map((_, i) => {
    const frame = newImage(width * 16, height * 16);
    transfer(sheet, frame, layout, i, false);
    return frame;
  });
}

function card(name: string, png: Buffer, layout: Layout, frames: PngImage[],
  icon?: Buffer, original?: Buffer, scenes?: PngImage[]) {
  return renderArtCard(name, original, png, 4, undefined, undefined, {
    width: layout.width, height: layout.height, icon,
    views: frames.map((frame, i) => ({
      label: layout.states[i],
      png: encodePng(frame),
      scene: scenes && encodePng(scenes[i]),
    })),
  });
}
export async function generateFurniture(
  root: string,
  mod: string,
  out: string | undefined,
  raw: Buffer,
  layout: Layout,
  block: number,
  palette?: string[],
  signal?: AbortSignal,
  chromaKey?: string,
) {
  const { width, height, columns, rows, states } = layout;
  const page = decodePng(raw);
  if (chromaKey) removeChromaKey(page, chromaKey, palette);
  const w = Math.floor(page.width / columns),
    h = Math.floor(page.height / rows);
  const cells = states.map((_, i) =>
    cropPixels(page, [(i % columns) * w, Math.floor(i / columns) * h, w, h]),
  );
  // Resolve soft edges before dominant sampling takes the median alpha.
  for (const { rgba } of cells) {
    for (let i = 3; i < rgba.length; i += 4)
      rgba[i] = rgba[i] > 100 ? 255 : 0;
  }
  const fitSubject = subjectBounds(cells);
  const sheet = newImage(width * 18 * columns, height * 18 * rows);
  const target = staticTarget([width * 16, height * 16]);
  async function fit(cell: PngImage, target: Buffer) {
    const { png } = await processStatic(
      target,
      encodePng(cell),
      { fitSubject, block, palette },
      signal,
    );
    return decodePng(png);
  }
  const frames: PngImage[] = [];
  for (const cell of cells) frames.push(await fit(cell, target));
  const icon = await fit(cells[0], staticTarget([32, 32]));
  if (!palette) {
    await styleFrames(frames, block, signal, 24, "adaptive");
    await styleFrames([icon], block, signal, 24, "adaptive");
  }
  // Keep the shared scale, then ground each finished sprite before adding tile gaps.
  frames.forEach((frame, i) => {
    const [, top, , visibleHeight] = subjectBounds([frame]);
    const shift = (frame.height - top - visibleHeight) * frame.width * 4;
    if (shift) frame.rgba.copyWithin(shift, 0).fill(0, 0, shift);
    transfer(sheet, frame, layout, i, true);
  });
  const tile = encodePng(sheet),
    item = encodePng(icon);
  const html = card(
    out ? basename(out, extname(out)) : "Furniture",
    tile,
    layout,
    frames,
    item,
    raw,
  );
  signal?.throwIfAborted();
  return withTilePreview(root, {
    ok: true,
    furniture: layout,
    artPreview: furniturePreview(frames, states),
    ...publishArtwork(root, mod, out, tile, html, item),
  });
}

export function finishFurniture(
  root: string,
  mod: string,
  p: Options & {
    source: string;
    out?: string;
    block?: number;
    palette?: string | string[];
    chromaKey?: string;
  },
  signal?: AbortSignal,
) {
  const path = modFile(root, mod, p.source, ".png");
  const saved = (
    basename(path) === "raw.png" && basename(dirname(path)).startsWith("art-")
      ? readGenerationReceipt(root, dirname(path))
      : undefined
  ) as (Options & { grid?: { block: number }; palette?: string[] }) | undefined;
  const layout = furnitureLayout({
    tileSize: p.tileSize ?? saved?.tileSize,
    states: p.states ?? saved?.states,
  });
  const out = artOutput(root, mod, { action: "process", out: p.out });
  return generateFurniture(
    root,
    mod,
    out,
    readRequired(root, path),
    layout,
    p.block ?? saved?.grid?.block ?? 2,
    getPalette(root, mod, p.palette ?? saved?.palette),
    signal,
    p.chromaKey,
  );
}

function itemLayout(itemId: number) {
  const file = new URL("../../docs/game-data/items.tsv", import.meta.url);
  const [header, ...rows] = readFileSync(file, "utf8").split(/\r?\n/);
  const row = rows.find(line => line.startsWith(itemId + "\t"))?.split("\t");
  if (!row) return;
  const columns = header.split("\t");
  return { key: "Images/Tiles_" + row[columns.indexOf("createTile")], style: Number(row[columns.indexOf("placeStyle")]) };
}

type Direction = "PlaceLeft" | "PlaceRight";

// Place cells on the world grid, retaining overhangs such as workbench legs.
function assembled(sheet: PngImage, key: string, style: number, direction?: Direction) {
  const tile = /^Images\/Tiles_(\d+)$/.exec(key);
  if (!tile) return;
  const poses = furniturePlacements(Number(tile[1])).filter(p => p.style === style);
  const pose = direction === undefined ? poses[0] : poses.find(p => p.direction === direction);
  if (!pose) return;
  const parts = pose.cells.map(({ rect: [x, y, w, h, top] }, i) => ({
    x, y, w, h,
    left: i % pose.width * 16 - Math.floor((w - 16) / 2),
    top: Math.floor(i / pose.width) * 16 + top,
  }));
  // A cropped style keeps the relative offsets of all its alternates.
  const full = parts.every(p => p.x + p.w <= sheet.width && p.y + p.h <= sheet.height);
  const cells = full ? [] : poses.flatMap(p => p.cells);
  const x0 = full ? 0 : Math.min(...cells.map(c => c.rect[0]));
  const y0 = full ? 0 : Math.min(...cells.map(c => c.rect[1]));
  if (parts.some(p => p.x - x0 < 0 || p.y - y0 < 0 ||
      p.x - x0 + p.w > sheet.width || p.y - y0 + p.h > sheet.height)) return;
  const left = Math.min(0, ...parts.map(p => p.left));
  const top = Math.min(0, ...parts.map(p => p.top));
  const width = Math.max(pose.width * 16, ...parts.map(p => p.left + p.w)) - left;
  const height = Math.max(pose.height * 16, ...parts.map(p => p.top + p.h)) - top;
  const frame = overlay([width, height], parts.map(p => ({
    source: key, crop: [p.x - x0, p.y - y0, p.w, p.h], offset: [p.left - left, p.top - top],
  })), [], () => sheet);
  const layout = furnitureLayout({ tileSize: [pose.width, pose.height] });
  const facing = pose.direction === "None" ? "" : " · " + pose.direction;
  return { layout, frames: [frame], label: `Layout: ${key} · style ${style}${facing}` };
}

export async function previewFurniture(
  root: string,
  mod: string,
  p: Options & { source: string; layoutKey?: string; itemId?: number; direction?: Direction; onGround?: boolean },
  signal?: AbortSignal,
) {
  const png = readArtReference(root, mod, p.source);
  const path = resolve(root, p.source.replaceAll("\\", "/"));
  const name = basename(path, extname(path));
  const sheet = decodePng(png);
  const original = extractedKey(root, path);
  const item = p.itemId === undefined ? undefined : itemLayout(p.itemId);
  const key = p.layoutKey ?? item?.key ?? original;
  let result;
  if (p.tileSize) {
    const layout = furnitureLayout(p);
    result = { layout, frames: unpack(sheet, layout), label: stateLayout(layout.columns, layout.rows) };
  } else if (key && (p.itemId === undefined || item)) {
    result = assembled(sheet, key, item?.style ?? 0, p.direction);
  }
  if (!result) {
    const image = await previewImage(root, () => mod, p.source, png, sheet, {}, signal);
    return {
      ...image, ok: true, path: portablePath(root, path), width: sheet.width, height: sheet.height,
      notes: [...image.notes, "NOTE: Furniture layout unavailable. Showing the complete sheet."],
    };
  }
  const { layout: furniture, frames, label } = result;
  const sibling = join(dirname(path), name + ".item.png");
  const icon = original ? undefined : readChecked(root, sibling);
  const stage = p.onGround ? await loadItemStage(root, mod, signal, "guide") : undefined;
  const scenes = stage?.guide ? frames.map(frame => guideScene(stage, frame)!) : undefined;
  const html = card(name, png, furniture, frames, icon, undefined, scenes);
  const grid = previewGrid(frames);
  const multiple = frames.length > 1;
  const margin = bottomMargin(frames[0]);
  const caption = [
    label,
    `Footprint: ${furniture.width} × ${furniture.height} tiles`,
    `Assembled size: ${frames[0].width} × ${frames[0].height} px`,
    margin === undefined ? "" : `Bottom transparent margin${multiple ? " (state 1)" : ""}: ${margin} px`,
    grid.reduction,
    `Image 1: ${multiple ? "All states" : "Assembled furniture"} at ${grid.zoom} zoom.${grid.order}`,
    ...furniture.states.map((s, i) => multiple ? (i + 1) + ". " + s : s),
  ].filter(Boolean).join("\n");
  const artPreview = [{ image: grid.image, caption }];
  const notes = original ? [] : gridNotes(p.source, png);
  if (scenes) {
    const comparison = previewGrid([scenes[0]]);
    artPreview.push({
      image: comparison.image,
      caption: `Image 2: Ground comparison at ${comparison.zoom} zoom.\n` +
        `Left: the vanilla Guide NPC. Right: ${multiple ? "state 1" : "the assembled furniture"}.\n` +
        "The ground is a size reference. This preview does not apply your mod’s drawing code.",
    });
  } else if (p.onGround) notes.push("NOTE: The Guide comparison is unavailable.");
  signal?.throwIfAborted();
  return withTilePreview(root, {
    ok: true,
    notes,
    artPreview,
    furniture,
    assembled: true,
    path: portablePath(root, path),
    item: icon ? portablePath(root, sibling) : undefined,
    card: publishArtOutput(
      root,
      join(mod, ".preview", name + ".modpage.html"),
      Buffer.from(html),
    ),
  });
}
