import { existsSync, readFileSync, readdirSync } from "node:fs";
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
function sourceImages(project, lights) {
  const src = modSource(project);
  const images = new Map();
  function scan(dir, category) {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const file = join(dir, entry.name);
      if (entry.isDirectory() && !["bin", "obj"].includes(entry.name)) {
        scan(file, entry.name.toLowerCase() in prefix ? entry.name.toLowerCase() : category);
      } else if (entry.isFile() && lights && /\.cs$/i.test(entry.name)) {
        try {
          sourceLights(readFileSync(file, "utf8"), basename(src), lights);
        } catch {
          // An unreadable source file must not hide the rest of the preview.
        }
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

// Recognize literal RGB and simple frame guards only. Never execute mod code.
function frameLight(body) {
  const alias = /^(?:var|Tile) (\w+)\s*=\s*Main\.tile\[\w+,\w+\];/.exec(body);
  if (alias) body = body.slice(alias[0].length).trim();
  const guard = /^if\s*\(([^()]+)\)\s*(?:\{([^{}]*)\}|return;([\s\S]*))$/.exec(body);
  const tests = [];
  if (guard) {
    for (const term of guard[1].split("&&")) {
      const match = /^(Main\.tile\[\w+,\w+\]|\w+)\.TileFrame([XY])(?:%(\d+))?(==|!=)(\d+)$/.exec(term.replace(/\s/g, ""));
      if (!match || (match[1] !== alias?.[1] && !match[1].startsWith("Main.tile["))) return;
      const [, , axis, divisor, op, value] = match;
      const mod = Number(divisor), expected = Number(value);
      if (mod === 0) return;
      tests.push(tile => {
        const frame = (axis === "X" ? tile.frameX : tile.frameY) ?? 0;
        const actual = mod ? frame % mod : frame;
        return op === "==" ? actual === expected : actual !== expected;
      });
    }
    body = guard[2] ?? guard[3];
  }
  const rgb = [];
  for (const part of body.split(";").map(s => s.trim()).filter(Boolean)) {
    const channel = /^([rgb])\s*=\s*(\d*\.?\d+)[fF]?$/.exec(part);
    if (!channel) return;
    rgb["rgb".indexOf(channel[1])] = Number(channel[2]);
  }
  if (![0, 1, 2].every(i => Number.isFinite(rgb[i]))) return;
  const invert = guard?.[3] !== undefined;
  return tile => tests.every(test => test(tile)) !== invert ? rgb : undefined;
}

function sourceLights(source, mod, lights) {
  if (!source.includes("ModifyLight")) return;
  const text = source.replace(/\/\/[^\r\n]*|\/\*[\s\S]*?\*\/|@?"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'/g, " ");
  for (const part of text.split(/\bclass\s+/).slice(1)) {
    const name = /^(\w+)/.exec(part)?.[1];
    const body = /\bvoid\s+ModifyLight\s*\([^)]*\)\s*\{((?:[^{}]|\{[^{}]*\})*)\}/.exec(part)?.[1];
    if (!name || !body || /tileLighted\s*\[\s*Type\s*\]\s*=\s*false/.test(part)) continue;
    const light = frameLight(body.trim().replace(/\s+/g, " ").replace(/\s*([[\],.])\s*/g, "$1"));
    if (light) lights.set(mod + "/" + name, light);
  }
}

export function loadSheets(workspace, project, names, glow) {
  const { tmlDir, gameDir, gameAssembly } = readPaths(workspace);
  const dirs = [
    tmlDir && join(tmlDir, "Content", "Images"),
    gameDir && join(vanillaContentDir(gameDir, gameAssembly ?? join(gameDir, "Terraria.exe")), "Images"),
  ].filter(Boolean);
  let modImages;
  if (glow && names.size) {
    const lights = new Map();
    modImages = sourceImages(project, lights);
    for (const [key, name] of names) {
      if (key.startsWith("tiles:") && lights.has(name)) glow.set(Number(key.slice(6)), lights.get(name));
    }
  }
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
        if (file) image = decodePng(readFileSync(file));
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
