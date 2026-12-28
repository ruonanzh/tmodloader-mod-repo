import { furniturePreview } from "./art-context.ts";
import { basename, dirname, extname, join } from "node:path";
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

function card(
  name: string,
  png: Buffer,
  layout: Layout,
  icon?: Buffer,
  original?: Buffer,
) {
  const sheet = decodePng(png);
  const { width, height, columns, rows, states } = layout;
  if (
    sheet.width < width * columns * 18 - 2 ||
    sheet.height < height * rows * 18 - 2
  )
    throw Error("INVALID_LAYOUT");
  const frames = states.map((_, i) => {
    const frame = newImage(width * 16, height * 16);
    transfer(sheet, frame, layout, i, false);
    return frame;
  });
  const views = frames.map((frame, i) => ({
    label: states[i],
    png: encodePng(frame),
  }));
  const html = renderArtCard(name, original, png, 4, undefined, undefined, {
    width,
    height,
    icon,
    views,
  });
  return { html, artPreview: furniturePreview(frames, states) };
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
  const { html, artPreview } = card(
    out ? basename(out, extname(out)) : "Furniture",
    tile,
    layout,
    item,
    raw,
  );
  signal?.throwIfAborted();
  return withTilePreview(root, {
    ok: true,
    furniture: layout,
    artPreview,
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

export function previewFurniture(
  root: string,
  mod: string,
  p: Options & { source: string },
) {
  const path = modFile(root, mod, p.source, ".png");
  const name = basename(path, extname(path));
  const sibling = join(dirname(path), name + ".item.png");
  const icon = readChecked(root, sibling);
  const furniture = furnitureLayout(p);
  const png = readRequired(root, path);
  const { html, artPreview } = card(name, png, furniture, icon);
  return withTilePreview(root, {
    ok: true,
    notes: gridNotes(p.source, png),
    artPreview,
    furniture,
    path: portablePath(root, path),
    item: icon ? portablePath(root, sibling) : undefined,
    card: publishArtOutput(
      root,
      join(mod, ".preview", name + ".modpage.html"),
      Buffer.from(html),
    ),
  });
}
