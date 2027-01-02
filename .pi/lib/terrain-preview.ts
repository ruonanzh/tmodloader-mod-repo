import { decodePng, encodePng, type PngImage } from "./art-png.ts";
import { vanillaTexture } from "./art-tool-files.ts";
import { newImage } from "./static-art.ts";
import { baseMaterial, frameChoices, framePattern, variantAt } from "./terrain-frames.ts";

export type TerrainKind = "block" | "grass" | "wall";

// Adapted from Terraria's tools/scene/terrain.mjs. # is the user's sheet, d is its substrate.
const shapes = {
  block: [
    "##..#####..##",
    "##..#####..##",
    "#############",
    "#############",
    "#####...#####",
    "####.....####",
    "###.......###",
  ],
  grass: [
    "....#####....",
    "..##ddddd##..",
    ".#ddddddddd#.",
    "#ddddddddddd#",
    "#ddddddddddd#",
    "#ddddddddddd#",
    "#############",
  ],
  wall: [
    "...##...##...",
    "..#########..",
    ".###########.",
    "#############",
    "#####...#####",
    "#####...#####",
    "#####...#####",
  ],
};
const fill = (c: string) => c.repeat(13);
const flat = [fill("#"), ...Array(5).fill(fill("d"))];
const surface = Array(7).fill(fill("#"));
const windowRows = [...surface];
windowRows.fill("####.....####", 2, 5);
const bank = [
  ".............",
  "....####.....",
  "...#dddd##...",
  "###ddddddd###",
  fill("d"),
  fill("d"),
  fill("d"),
];
const soilNames: Record<number, string> = { 0: "Dirt", 1: "Stone", 38: "Gray Brick", 57: "Ash", 59: "Mud" };

export function defaultLayout(type: TerrainKind, { width, height }: PngImage) {
  if (type === "block" && width === 288 && height === 270) return "Images/Tiles_38";
  if (type === "grass" && width === 288 && (height === 396 || height === 1980)) return "Images/Tiles_2";
  if (type === "wall" && width === 468 && height === 180) return "Images/Wall_5";
}

export async function terrainViews(
  root: string,
  mod: string,
  sheet: PngImage,
  type: TerrainKind,
  key: string,
  signal?: AbortSignal,
) {
  const match = /^Images\/(Tiles|Wall)_(\d+)$/.exec(key);
  const wall = type === "wall",
    grass = type === "grass";
  if (!match || (match[1] === "Wall") !== wall) return;
  const id = Number(match[2]),
    kind = wall ? "walls" : "tiles";
  const pattern = framePattern(kind, id);
  if (!pattern || (!wall && grass !== (baseMaterial(id) !== undefined))) return;
  const size = wall ? 32 : 16,
    pad = wall ? 8 : 0;
  const soil = grass ? baseMaterial(id) : 0;
  let base: PngImage | undefined;
  if (!wall) {
    try {
      base = decodePng(await vanillaTexture(root, mod, "Images/Tiles_" + soil, signal));
    } catch {
      signal?.throwIfAborted();
      // A missing game installation should not prevent a project PNG preview.
    }
  }

  // Use the same coordinates for every preview, including the real-game comparison.
  const left = 2100,
    top = 192;
  function scene(rows: string[]) {
    const canvas = newImage(rows[0].length * 16 + pad * 2, rows.length * 16 + pad * 2);
    const at = (x: number, y: number) => {
      const c = rows[y - top]?.[x - left];
      if (c === "d") return { blockId: soil };
      if (c !== "#") return {};
      return wall ? { wallId: id } : { blockId: id };
    };
    for (let dy = 0; dy < rows.length; dy++)
      for (let dx = 0; dx < rows[dy].length; dx++) {
        const c = rows[dy][dx];
        if (c === ".") continue;
        const x = left + dx,
          y = top + dy;
        const image = c === "d" ? base : sheet;
        const frame = frameChoices(kind, c === "d" ? soil : id, x, y, at)?.[variantAt(x, y)];
        if (!frame || (image && (frame[0] + size > image.width || frame[1] + size > image.height))) return;
        for (let v = 0; v < size; v++)
          for (let u = 0; u < size; u++) {
            const pixel = image
              ? image.rgba.readUInt32BE(4 * ((frame[1] + v) * image.width + frame[0] + u))
              : soil === 0
                ? 0x976b4bff
                : 0x777777ff;
            if (pixel & 255)
              canvas.rgba.writeUInt32BE(pixel, 4 * ((dy * 16 + v) * canvas.width + dx * 16 + u));
          }
      }
    return encodePng(canvas);
  }

  const connections = scene(shapes[type]);
  const continuous = scene(grass ? flat : surface);
  const contact = scene(
    wall ? windowRows : grass ? bank : [...surface.slice(0, 4), ...Array(3).fill(fill("d"))],
  );
  if (!connections || !continuous || !contact) return;
  // Walls combine a 3x3 center pattern with the material's own repeat.
  const repeat =
    pattern.width === (wall ? 6 : 2) ? "2 × 2" : pattern.height === (wall ? 12 : 4) ? "3 × 4" : undefined;
  return {
    shapes: connections,
    surface: continuous,
    dirt: contact,
    wall,
    layout: { repeat, base: grass ? soilNames[soil] : undefined },
  };
}
