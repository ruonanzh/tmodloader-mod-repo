import { terrainPreview } from "./art-context.ts";
import { previewImage } from "./art-image.ts";
import { extractedKey } from "./asset-frames.ts";
import { defaultLayout, terrainViews, type TerrainKind } from "./terrain-preview.ts";
import { basename, dirname, extname, join, resolve } from "node:path";
import { renderArtCard } from "../../tools/art-card/render.ts";
import { decodePng, encodePng, type PngImage } from "./art-png.ts";
import { loadWall, wallIcon, wallSheet, wallViews } from "./wall-art.ts";
import { grassSheet, loadGrass } from "./grass-art.ts";
import { unfakePixels } from "./art-unfake.ts";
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
import { cropPixels, gridNotes, newImage } from "./static-art.ts";
import { paste } from "./static-pose-tool.ts";

const W = 288,
  H = 270;
const pixel = (a: PngImage, x: number, y: number) =>
  a.rgba.readUInt32BE((y * a.width + x) * 4);

export function blockPrompt(prompt: string) {
  return (
    "Create a seamless pixel art terrain texture for a Terraria-style 2D side-scrolling tilemap. " +
    prompt +
    "\nImage 1 is a 4 by 4 patch of connected terrain tiles. Match its pixel scale, density and side view. Draw one continuous square of the new material filling the whole image, repeatable in both directions. Use chunky square pixels with sharp edges, approximately 32 by 32 logical pixels across the entire patch. Flat lighting. No visible tile grid, gaps, margins, labels, separate sprites, sky, ground surface or scenery."
  );
}

export const missingBlockReference =
  "INVALID_REFERENCE: Supply a terrain tile sheet as reference.";

function template(png: Buffer) {
  const a = decodePng(png);
  if (a.width !== W || a.height !== H)
    throw Error(
      `INVALID_LAYOUT: Expected a ${W} x ${H} terrain tile sheet. Received ${a.width} x ${a.height}.`,
    );
  return a;
}

// Use the three connected interior variants, without the gaps or exposed edges.
export function blockReference(png: Buffer) {
  const a = template(png),
    patch = newImage(64, 64);
  const order = [0, 1, 2, 0, 1, 2, 0, 2, 2, 0, 1, 0, 1, 2, 0, 1];
  order.forEach((v, i) =>
    paste(
      patch,
      [(i % 4) * 16, Math.floor(i / 4) * 16, 16, 16],
      cropPixels(a, [18 * (v + 1), 18, 16, 16]),
    ),
  );
  return encodePng(patch);
}

function assemble(base: PngImage, material: PngImage) {
  const sheet = newImage(W * 4, H * 4);
  // The first 13 × 5 cells contain the normal frames. Colors exclusive to
  // transition frames belong to the adjoining material. Preserve them.
  const colors = new Set<number>();
  for (let y = 0; y < 90; y++)
    for (let x = 0; x < 234; x++) {
      const c = pixel(base, x, y);
      if (c & 255) colors.add(c);
    }
  const brightness = (c: number) =>
    (c >>> 24) + ((c >>> 16) & 255) + ((c >>> 8) & 255);
  const edge = [...colors].sort((a, b) => brightness(a) - brightness(b))[0];
  const interior = new Set<number>();
  for (let y = 18; y < 34; y++)
    for (let x = 18; x < 72; x++) interior.add(pixel(base, x, y));
  const hasOutline = !interior.has(edge);
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const original = pixel(base, x, y);
      if (!(original & 255) || x % 18 >= 16 || y % 18 >= 16) continue;
      const fixed = !colors.has(original) || (hasOutline && original === edge);
      for (let j = 0; j < 4; j++)
        for (let i = 0; i < 4; i++) {
          const c = fixed
            ? original
            : pixel(material, i * 8 + ((x % 18) >> 1), j * 8 + ((y % 18) >> 1));
          const offset = ((j * H + y) * sheet.width + i * W + x) * 4;
          sheet.rgba.writeUInt32BE(c, offset);
          sheet.rgba[offset + 3] = original & 255;
        }
    }
  return sheet;
}

// Vanilla frame indices (16 columns) recorded from WorldGen.TileFrame.
// Each scene reads the final PNG, including any edits made before preview.
function scene(sheet: PngImage, rows: number[][], soil = false) {
  const canvas = newImage(rows[0].length * 16, rows.length * 16);
  const dirt = Buffer.from([151, 107, 75, 255]);
  if (soil) canvas.rgba.fill(dirt);
  rows.forEach((row, y) =>
    row.forEach((frame, x) => {
      if (frame === -2) {
        for (let i = 0; i < 16; i++) {
          const start = ((y * 16 + i) * canvas.width + x * 16) * 4;
          canvas.rgba.fill(dirt, start, start + 64);
        }
      }
      if (frame < 0) return;
      const u = (x % 4) * W + (frame % 16) * 18,
        v = (y % 4) * (sheet.height / 4) + Math.floor(frame / 16) * 18;
      paste(
        canvas,
        [x * 16, y * 16, 16, 16],
        cropPixels(sheet, [u, v, 16, 16]),
      );
    }),
  );
  return encodePng(canvas);
}

// Grass frames from tML. -1 is air and -2 is exposed dirt.
export function grassViews(sheet: PngImage) {
  return {
    surface: scene(sheet, [
      [-1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1],
      [48, 3, 2, 2, 3, 2, 2, 2, 2, 2, 2, 2, 51],
      [-2, -2, -2, -2, -2, -2, -2, -2, -2, -2, -2, -2, -2],
      [-2, -2, -2, -2, -2, -2, -2, -2, -2, -2, -2, -2, -2],
      [-2, -2, -2, -2, -2, -2, -2, -2, -2, -2, -2, -2, -2],
      [-2, -2, -2, -2, -2, -2, -2, -2, -2, -2, -2, -2, -2],
    ]),
    dirt: scene(sheet, [
      [-1, -1, -1, -1, 48, 3, 2, 51, -1, -1, -1, -1, -1],
      [-1, -1, -1, 52, 131, -2, -2, -2, 51, -1, -1, -1, -1],
      [-1, -1, 52, 99, -2, -2, -2, -2, 162, 51, -1, -1, -1],
      [48, 3, 99, -2, -2, -2, -2, -2, -2, 98, 3, 1, 49],
      [0, -2, -2, -2, -2, -2, -2, -2, -2, -2, -2, -2, 4],
      [32, -2, -2, -2, -2, -2, -2, -2, -2, -2, -2, -2, 36],
      [64, 35, 33, 33, 35, 33, 33, 35, 33, 33, 35, 33, 65],
    ]),
    shapes: scene(sheet, [
      [48, 53, -1, -1, -1, 245, 70, 250, -1, -1, -1, 48, 49],
      [-2, 130, 51, -1, 246, 265, -1, 262, 249, -1, 50, 131, -2],
      [-2, -2, 130, 3, 341, -1, -1, -1, 321, 3, 163, -2, -2],
      [-2, -2, -2, -2, 36, -1, -1, -1, 0, -2, -2, -2, -2],
      [-2, -2, -2, 182, 130, 2, 1, 2, 131, 182, -2, -2, -2],
      [-2, 19, 183, -2, -2, -2, -2, -2, -2, -2, 184, 18, -2],
      [64, 197, -2, -2, -2, -2, -2, -2, -2, -2, -2, 192, 65],
    ]),
  };
}

function card(
  name: string,
  sheet: PngImage,
  icon?: Buffer,
  reference?: Buffer,
  raw?: Buffer,
  wall = false,
) {
  const grass = !wall && sheet.width === 4 * W && sheet.height === 4 * 396;
  const views = wall
    ? wallViews(sheet)
    : grass
      ? grassViews(sheet)
      : blockViews(sheet);
  const page = wall ? sheet : cropPixels(sheet, [0, 0, W, grass ? 396 : H]);
  return {
    html: renderArtCard(name, raw, encodePng(page), 1, undefined, undefined, {
      ...views,
      icon,
      reference,
    }),
    artPreview: terrainPreview(
      views,
      wall ? "wall" : grass ? "grass" : "block",
    ),
  };
}

function blockViews(sheet: PngImage) {
  if (sheet.width !== 4 * W || sheet.height !== 4 * H)
    throw Error(
      `INVALID_LAYOUT: Expected a ${4 * W} x ${4 * H} generated terrain tile sheet. Received ${sheet.width} x ${sheet.height}.`,
    );
  const shapes = scene(sheet, [
    [57, -1, -1, -1, 52, 1, 2, 53, -1, 48, 1, 3, 51],
    [-1, -1, -1, -1, 0, 17, 17, 20, -1, 16, 17, 19, 20],
    [25, 70, 44, -1, 32, 17, 17, 20, -1, 0, 17, 17, 20],
    [-1, -1, -1, -1, 0, 19, 18, 20, -1, 68, 33, 34, 67],
    [6, -1, -1, -1, 66, 34, 33, 67, -1, -1, -1, -1, -1],
    [37, -1, -1, -1, -1, -1, -1, -1, -1, 52, 3, 2, 53],
    [64, 72, 12, -1, -1, 9, 70, 72, 70, 33, 35, 33, 65],
  ]);
  const dirt = scene(
    sheet,
    [
      [-1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1],
      [-1, -1, -1, -1, 114, 105, 104, 105, 115, -1, -1, -1, -1],
      [-1, -1, 114, 106, 161, 18, 19, 19, 128, 106, 106, 156, -1],
      [-1, -1, 98, 81, 19, 17, 17, 19, 17, 17, 152, -1, -1],
      [-1, -1, -1, 98, 89, 113, 17, 112, 89, 88, 131, -1, -1],
      [-1, -1, -1, -1, -1, 130, 90, 163, -1, -1, -1, -1, -1],
      [-1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1],
    ],
    true,
  );
  const surface = scene(
    sheet,
    Array.from({ length: 7 }, (_, y) =>
      Array.from({ length: 13 }, (_, x) => {
        if (!y) return x === 0 ? 48 : x === 12 ? 49 : 1;
        if (y === 6) return x === 0 ? 64 : x === 12 ? 65 : 33;
        return x === 0 ? 0 : x === 12 ? 4 : 17;
      }),
    ),
  );
  return { surface, dirt, shapes };
}

// Keep the entire repeat unit. Padding or cropping would break the seam.
function samplingSquare(source: PngImage, grid = 32) {
  const { width, height } = source;
  if (width === height && width % grid === 0) return source;
  const side = Math.max(1, Math.round(Math.sqrt(width * height) / grid)) * grid;
  const square = newImage(side, side);
  for (let y = 0; y < side; y++) {
    const sy = Math.floor(((y + 0.5) * height) / side);
    for (let x = 0; x < side; x++) {
      const sx = Math.floor(((x + 0.5) * width) / side);
      square.rgba.writeUInt32BE(pixel(source, sx, sy), 4 * (y * side + x));
    }
  }
  return square;
}

export async function generateBlock(
  root: string,
  mod: string,
  out: string | undefined,
  source: Buffer,
  raw: Buffer,
  palette?: string[],
  signal?: AbortSignal,
) {
  const base = template(source);
  const a = samplingSquare(decodePng(raw));
  const material = await unfakePixels(a, a.width / 32, palette ?? 24, signal);
  return publishTerrain(
    root,
    mod,
    out,
    assemble(base, material),
    raw,
    blockReference(source),
    signal,
  );
}

export async function generateGrass(
  root: string,
  mod: string,
  out: string | undefined,
  source: Buffer,
  raw: Buffer,
  palette?: string[],
  signal?: AbortSignal,
  reference?: Buffer,
) {
  const sheet = await grassSheet(
    decodePng(source),
    decodePng(raw),
    palette,
    signal,
  );
  return publishTerrain(root, mod, out, sheet, raw, reference, signal);
}

export async function generateWall(
  root: string,
  mod: string,
  out: string | undefined,
  source: Buffer,
  raw: Buffer,
  palette?: string[],
  signal?: AbortSignal,
  reference?: Buffer,
) {
  const a = samplingSquare(decodePng(raw), 16);
  const material = await unfakePixels(a, a.width / 16, palette ?? 24, signal);
  const sheet = wallSheet(decodePng(source), material);
  return publishTerrain(root, mod, out, sheet, raw, reference, signal, true);
}

function publishTerrain(
  root: string,
  mod: string,
  out: string | undefined,
  sheet: PngImage,
  raw: Buffer,
  reference?: Buffer,
  signal?: AbortSignal,
  wall = false,
) {
  const item = wall
    ? wallIcon(sheet)
    : encodePng(cropPixels(sheet, [162, 54, 16, 16]));
  const { html, artPreview } = card(
    out ? basename(out, extname(out)) : "Block",
    sheet,
    item,
    reference,
    raw,
    wall,
  );
  signal?.throwIfAborted();
  return withTilePreview(root, {
    ok: true,
    terrain: true,
    artPreview,
    ...(wall ? { wall: true } : { pageHeight: sheet.height / 4 }),
    ...publishArtwork(root, mod, out, encodePng(sheet), html, item),
  });
}

export async function finishBlock(
  root: string,
  mod: string,
  p: {
    source: string;
    grass?: boolean;
    wall?: boolean;
    reference?: string;
    out?: string;
    palette?: string | string[];
  },
  signal?: AbortSignal,
) {
  const path = modFile(root, mod, p.source, ".png"),
    job = dirname(path);
  const saved =
    basename(path) === "raw.png" && basename(job).startsWith("art-");
  const receipt = saved
    ? (readGenerationReceipt(root, job) as { palette?: string[] } | undefined)
    : undefined;
  const out = artOutput(root, mod, { action: "process", out: p.out });
  const palette = getPalette(root, mod, p.palette ?? receipt?.palette);
  if (p.grass || p.wall) {
    const original = saved && readChecked(root, join(job, "original.png"));
    const { source, sample } = original
      ? { source: original, sample: readChecked(root, join(job, "style.png")) }
      : await (p.wall ? loadWall : loadGrass)(root, mod, signal);
    return (p.wall ? generateWall : generateGrass)(
      root,
      mod,
      out,
      source,
      readRequired(root, path),
      palette,
      signal,
      sample,
    );
  }
  const ref = p.reference
    ? readArtReference(root, mod, p.reference)
    : saved && readChecked(root, join(job, "original.png"));
  if (!ref) throw Error(missingBlockReference);
  return generateBlock(
    root,
    mod,
    out,
    ref,
    readRequired(root, path),
    palette,
    signal,
  );
}

export async function previewBlock(
  root: string,
  mod: string,
  source: string,
  type: TerrainKind,
  layoutKey?: string,
  signal?: AbortSignal,
) {
  const bytes = readArtReference(root, mod, source);
  const path = resolve(root, source.replaceAll("\\", "/"));
  const name = basename(path, extname(path));
  const sheet = decodePng(bytes);
  const { width, height } = sheet;
  const wall = type === "wall";
  const original = extractedKey(root, path);
  const key = layoutKey ?? original ?? defaultLayout(type, sheet);
  const generated = !key && (wall
    ? width === 468 && height === 252
    : width === 4 * W && height === 4 * (type === "grass" ? 396 : H));
  const views = key && await terrainViews(root, mod, sheet, type, key, signal);
  if (!views && !generated) {
    const image = await previewImage(root, () => mod, source, bytes, sheet, {}, signal);
    return {
      ...image, ok: true, path: portablePath(root, path), width, height,
      notes: [...image.notes, "NOTE: Showing the complete sheet. The connection layout is unknown."],
    };
  }
  const sibling = join(dirname(path), name + ".item.png");
  const icon = original ? undefined : readChecked(root, sibling);
  const { html, artPreview } = views ? {
    html: renderArtCard(name, undefined, bytes, 1, undefined, undefined, { ...views, icon }),
    artPreview: terrainPreview(views, type, views.layout.base),
  } : card(name, sheet, icon, undefined, undefined, wall);
  signal?.throwIfAborted();
  return withTilePreview(root, {
    ok: true,
    notes: original ? [] : gridNotes(source, sheet),
    terrain: true,
    artPreview,
    ...(views ? { layoutKey: key, width, height, wall }
      : wall ? { wall: true } : { pageHeight: sheet.height / 4 }),
    path: portablePath(root, path),
    item: icon ? portablePath(root, sibling) : undefined,
    card: publishArtOutput(
      root,
      join(mod, ".preview", name + ".modpage.html"),
      Buffer.from(html),
    ),
  });
}
