import { lstatSync, existsSync, readFileSync, readdirSync } from "node:fs";
import { basename, join } from "node:path";
import { readPaths, vanillaContentDir } from "../../../.pi/lib/game-paths.ts";
import { decodePng, MAX_IMAGE_PIXELS } from "../../../.pi/lib/art-png.ts";
import { modSource } from "../../../.pi/lib/mod-project.ts";
import { paints, paintGroup, paintPixels, readXnbTexture } from "../../../vendor/tmodmanager/sprites.mjs";

const prefix = {
  tiles: "Tiles_",
  walls: "Wall_",
  items: "Item_",
  liquids: "Liquid_",
  treetops: "Tree_Tops_",
  treebranches: "Tree_Branches_",
  trunks: "Tiles_5_",
  shroomtops: "Shroom_Tops",
};

// Only index files under the current source directory. Never turn names from a save into paths.
function sourceImages(project) {
  const src = modSource(project);
  const images = new Map();
  function scan(dir, category) {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const file = join(dir, entry.name);
      if (entry.isDirectory() && !["bin", "obj"].includes(entry.name)) {
        scan(file, entry.name.toLowerCase() in prefix ? entry.name.toLowerCase() : category);
      } else if (entry.isFile() && /\.png$/i.test(entry.name)) {
        const name = basename(src) + "/" + entry.name.slice(0, -4);
        images.set(category + ":" + name, file);
        if (!images.has(name)) images.set(name, file);
        else images.set(name, null);
      }
    }
  }
  if (src) scan(src, "");
  return images;
}

// A constant RGB triplet is enough for common light-emitting Mod tiles.
// Skip computed colors rather than executing project code.
function constantLight(file) {
  const source = file.slice(0, -4) + ".cs";
  if (!lstatSync(source, { throwIfNoEntry: false })?.isFile()) return;
  const text = readFileSync(source, "utf8");
  const body = /void\s+ModifyLight\s*\([^)]*\)\s*\{([^{}]*)\}/.exec(text)?.[1];
  if (!body) return;
  const channels = ["r", "g", "b"].map((channel) =>
    Number(new RegExp(String.raw`\b${channel}\s*=\s*([\d.]+)[fF]?\s*;`).exec(body)?.[1]),
  );
  if (channels.every(Number.isFinite)) return channels;
}

export function loadSheets(workspace, project, names, glow) {
  const { tmlDir, gameDir, gameAssembly } = readPaths(workspace);
  const dirs = [
    tmlDir && join(tmlDir, "Content", "Images"),
    gameDir && join(vanillaContentDir(gameDir, gameAssembly ?? join(gameDir, "Terraria.exe")), "Images"),
  ].filter(Boolean);
  let modImages;
  const cache = new Map(),
    missing = new Set();

  function load(kind, id) {
    const mod = names.get(kind + ":" + id);
    const name = mod ?? prefix[kind] + (kind === "shroomtops" ? "" : id);
    try {
      let image;
      if (mod) {
        modImages ??= sourceImages(project);
        const file = modImages.get(kind + ":" + mod) ?? modImages.get(mod);
        if (file) {
          image = decodePng(readFileSync(file));
          if (kind === "tiles") glow.set(id, constantLight(file));
        }
      } else {
        for (const dir of dirs) {
          const file = join(dir, name + ".xnb");
          if (!existsSync(file)) continue;
          const xnb = readFileSync(file);
          if (xnb[5] & 128 && xnb.readUInt32LE(10) > MAX_IMAGE_PIXELS * 4 + 65536) break;
          image = readXnbTexture(xnb);
          break;
        }
      }
      if (image) return { ...image, naturalWidth: image.width, naturalHeight: image.height };
    } catch {
      // One damaged or unsupported texture should not hide the rest of the region.
    }
    missing.add(name);
    return null;
  }

  function sheet(kind, id, paint = 0, style = -1) {
    const tinted = paints(paint);
    const key = kind + ":" + id + (tinted ? ":" + paint + ":" + style : "");
    if (cache.has(key)) return cache.get(key);
    let image = tinted ? sheet(kind, id) : load(kind, id);
    if (tinted && image) {
      const rgba = Buffer.from(image.rgba);
      paintPixels(
        new Uint8ClampedArray(rgba.buffer, rgba.byteOffset, rgba.length),
        paint,
        paintGroup(kind, id, style),
        kind === "walls",
      );
      image = { ...image, rgba };
    }
    cache.set(key, image);
    return image;
  }
  return { sheet, missing };
}
