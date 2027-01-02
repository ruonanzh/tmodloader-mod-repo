import { readFileSync } from "node:fs";
import { drawSprites } from "../../../vendor/tmodmanager/sprites.mjs";
import { MAX_IMAGE_PIXELS } from "../../../.pi/lib/art-png.ts";
import { frameChoices, variantAt } from "../../../.pi/lib/terrain-frames.ts";
import { visitModLayer } from "../twld.mjs";
import { loadSheets } from "./sheets.mjs";
import { framedPainter } from "./framed.mjs";
import { shade, lightPadding } from "./light.mjs";

// tModManager uses Canvas drawImage. These crops use nearest-neighbor sampling
// on an opaque RGBA surface. No browser or native canvas is needed.
class Surface {
  globalAlpha = 1;
  constructor(width, height) {
    this.width = width;
    this.height = height;
    this.rgba = Buffer.alloc(width * height * 4);
    this.rgba.fill(Buffer.from([139, 194, 246, 255]));
  }
  drawImage(img, sx, sy, sw, sh, x, y, w, h, mirror = false) {
    // Walls overhang half a cell. Odd zoom widths can leave half-pixel origins.
    x = Math.round(x);
    y = Math.round(y);
    const src = img.rgba,
      dst = this.rgba;
    for (let v = Math.max(0, -y); v < Math.min(h, this.height - y); v++) {
      const row = sy + Math.floor((v * sh) / h);
      if (row < 0 || row >= img.height) continue;
      for (let u = Math.max(0, -x); u < Math.min(w, this.width - x); u++) {
        const col = sx + Math.floor(((mirror ? w - 1 - u : u) * sw) / w);
        if (col < 0 || col >= img.width) continue;
        const i = (row * img.width + col) * 4,
          j = ((y + v) * this.width + x + u) * 4;
        const a = src[i + 3] * this.globalAlpha;
        if (!a) continue;
        if (a === 255) {
          dst[j] = src[i];
          dst[j + 1] = src[i + 1];
          dst[j + 2] = src[i + 2];
        } else
          for (let b = 0; b < 3; b++)
            dst[j + b] = Math.round((src[i + b] * a + dst[j + b] * (255 - a)) / 255);
      }
    }
  }
}

function typesForWorld() {
  const solid = [],
    frameImportant = [];
  const text = readFileSync(new URL("../../../docs/game-data/tiles.tsv", import.meta.url), "utf8");
  for (const line of text.trimEnd().split(/\r?\n/).slice(1)) {
    const [id, , , , s, f] = line.split("\t");
    solid[id] = s === "true";
    frameImportant[id] = f === "true";
  }
  return { solid, frameImportant, glow: new Map(), tiles: [], walls: [], pageHeight: [], furniture: [] };
}

// One representative vanilla ID per shared tML frame pattern.
const soilLayouts = new Map([[0, 2], [59, 60], [57, 633], [1, 179], [38, 512]]);
function applyTerrain(terrain, names, types, sheet) {
  if (!terrain) return;
  for (const [key, name] of names) {
    const [kind, local] = key.split(":");
    const id = Number(local), entry = terrain[kind]?.[name];
    if (!entry) continue;
    if (kind === "walls") {
      types.walls[id] = [5, 179, 224][entry.largeFrames ?? 0];
      continue;
    }
    if (types.frameImportant[id]) {
      if (entry.coordinateHeights?.length) types.furniture[id] = entry;
      continue;
    }
    if (entry.solid) types.solid[id] = true;
    if (entry.eightWay) types.tiles[id] = 385;
    else if (entry.soil !== undefined) types.tiles[id] = soilLayouts.get(entry.soil);
    else if (entry.solid) types.tiles[id] = [8, 357, 409][entry.largeFrames ?? 0];
    if (entry.paged && types.tiles[id] !== undefined) {
      const image = sheet("tiles", id);
      const height = entry.soil === undefined ? 270 : 396;
      if (image?.width === 4 * 288 && image.height === 4 * height) types.pageHeight[id] = height;
    }
  }
}

// Assign local sprite IDs, independent of the load order and saved mod IDs.
function modCells(tiles, twld, rect, types, names, pad) {
  const cells = new Map(),
    ids = new Map();
  const firstId = types.frameImportant.length;
  for (const layer of ["tile", "wall"]) {
    visitModLayer(
      twld.tiles,
      layer,
      (index, entry, color, frameX, frameY) => {
        const x = Math.floor(index / tiles.height),
          y = index % tiles.height;
        if (x < rect.x - pad || x > rect.x + rect.width + pad || y < rect.y - pad || y > rect.y + rect.height + pad)
          return;
        const key = layer + ":" + entry.value;
        if (!ids.has(key)) {
          const id = firstId + ids.size;
          ids.set(key, id);
          names.set(layer + "s:" + id, entry.mod + "/" + entry.name);
          if (layer === "tile") types.frameImportant[id] = !!entry.framed;
        }
        const id = ids.get(key);
        const cell = cells.get(index) ?? {};
        if (layer === "tile") Object.assign(cell, { blockId: id, blockColor: color, frameX, frameY });
        else Object.assign(cell, { wallId: id, wallColor: color });
        cells.set(index, cell);
      },
      tiles.width * tiles.height,
    );
  }
  return cells;
}

// Convert only the chunks touched by the draw pass to tModManager's 16-byte layout.
const edge = 64;
function chunks(tiles, cellAt, types, rect, zoom) {
  const cache = new Map();
  // Match drawSprites' rounded cell boundaries. At overview scale most cells
  // occupy no pixels, but remain available as neighbors of the visible ones.
  const visible = n => Math.round((n + 1) * zoom) !== Math.round(n * zoom);
  const neighbor = (x, y) => x >= 0 && y >= 0 && x < tiles.width && y < tiles.height ? cellAt(x, y) : undefined;
  return (cx, cy) => {
    if (cx < 0 || cy < 0 || cx * edge >= tiles.width || cy * edge >= tiles.height) return null;
    const key = cy * Math.ceil(tiles.width / edge) + cx;
    if (cache.has(key)) return cache.get(key);
    const width = Math.min(edge, tiles.width - cx * edge),
      height = Math.min(edge, tiles.height - cy * edge);
    // Sample the one-cell border too, including neighbors outside the requested crop.
    const left = cx * edge, top = cy * edge;
    const cells = zoom >= 1 && new Array((width + 2) * (height + 2));
    const slot = (x, y) => (y - top + 1) * (width + 2) + x - left + 1;
    const at = cells ? (x, y) => cells[slot(x, y)] : neighbor;
    if (cells) {
      for (let y = Math.max(0, top - 1); y < Math.min(tiles.height, top + height + 1); y++)
        for (let x = Math.max(0, left - 1); x < Math.min(tiles.width, left + width + 1); x++)
          cells[slot(x, y)] = cellAt(x, y);
    }
    const data = new DataView(new ArrayBuffer(width * height * 16));
    for (let y = 0; y < height; y++)
      for (let x = 0; x < width; x++) {
        const k = (y * width + x) * 16, tx = left + x, ty = top + y;
        const cell = cells ? at(tx, ty) : cellAt(tx, ty);
        const id = cell.invisibleBlock ? 65535 : (cell.blockId ?? 65535);
        const wall = cell.invisibleWall ? 0 : (cell.wallId ?? 0);
        const framed = types.frameImportant[id];
        data.setUint16(k, id, true);
        data.setUint16(k + 6, wall, true);
        if (framed) {
          data.setInt16(k + 2, cell.frameX ?? 0, true);
          data.setInt16(k + 4, cell.frameY ?? 0, true);
        }
        if (zoom >= 1 || (visible(tx - rect.x) && visible(ty - rect.y))) {
          const v = variantAt(tx, ty);
          if (id !== 65535 && !framed) {
            const frame = !cell.slope && frameChoices("tiles", id, tx, ty, at, types.tiles)?.[v];
            const page = types.pageHeight[id];
            data.setInt16(k + 2, frame ? frame[0] + (page ? tx % 4 * 288 : 0) : -1, true);
            data.setInt16(k + 4, frame ? frame[1] + (page ? ty % 4 * page : 0) : -1, true);
          }
          if (wall) {
            const frame = frameChoices("walls", wall, tx, ty, at, types.walls)?.[v];
            data.setUint8(k + 10, frame ? frame[0] / 36 : 255);
            data.setUint8(k + 11, frame ? frame[1] / 36 : 255);
          }
        }
        data.setUint8(k + 8, (cell.slope ?? 0) | (cell.actuated ? 8 : 0) | (cell.liquidAmount ? 16 : 0));
        data.setUint8(k + 9, cell.blockColor ?? 0);
        data.setUint8(k + 12, (cell.liquidType ?? 1) - 1);
        data.setUint8(k + 13, cell.liquidAmount ?? 0);
        data.setUint8(k + 14, cell.wallColor ?? 0);
      }
    const chunk = { width, height, stride: 16, data, pixels: null };
    if (cache.size >= 512) cache.delete(cache.keys().next().value);
    cache.set(key, chunk);
    return chunk;
  };
}

function drawDisplays(ctx, rect, zoom, wld, twld, names, sheet) {
  const overlay = new Map(
    (twld.tileEntities ?? [])
      .filter((e) => e.mod === "Terraria" && e.data?.item)
      .map((e) => [e.X + "," + e.Y, e.data.item]),
  );
  for (const { type, position, item } of wld.tileEntities.entities) {
    if (![1, 4, 6].includes(type)) continue;
    const { x, y } = position;
    if (x < rect.x - 3 || x >= rect.x + rect.width || y < rect.y - 3 || y >= rect.y + rect.height) continue;
    const saved = overlay.get(x + "," + y);
    let id = saved?.id ?? item?.id;
    if (saved?.mod && saved.mod !== "Terraria") {
      id = saved.mod + "/" + saved.name;
      names.set("items:" + id, id);
    }
    if (!id) continue;
    const im = sheet("items", id);
    if (!im) continue;
    const frame = wld.worldTiles.tiles.getTile(x, y).frameX ?? 0;
    const food = type === 6,
      rack = type === 4;
    const w = im.width,
      h = food ? Math.floor(im.height / 3) : im.height;
    const scale = (zoom / 16) * (food ? 1 : Math.min(1, (rack ? 40 : 20) / Math.max(w, h)));
    const dw = Math.round(w * scale),
      dh = Math.round(h * scale);
    const mid = (rack ? 1.5 : food ? 0.5 : 1) * zoom;
    const dx = Math.round((x - rect.x) * zoom + mid - dw / 2);
    const dy = Math.round((y - rect.y) * zoom + (food ? (zoom * 18) / 16 - dh : mid - dh / 2));
    ctx.drawImage(im, 0, food ? 2 * h : 0, w, h, dx, dy, dw, dh, food ? frame === 0 : rack && frame >= 54);
  }
}

export function renderTexture(workspace, project, wld, twld, rect, maxEdge, fullBright = false, terrain) {
  const {
    header,
    worldTiles: { tiles },
  } = wld;
  const types = typesForWorld(),
    names = new Map();
  const mods = modCells(tiles, twld, rect, types, names, fullBright ? 2 : lightPadding);
  const cellAt = (x, y) => Object.assign(tiles.getTile(x, y), mods.get(tiles.index(x, y)));
  const { sheet, missing } = loadSheets(workspace, project, names, fullBright ? undefined : types.glow);
  applyTerrain(terrain, names, types, sheet);
  const zoom = Math.min(16, maxEdge / Math.max(rect.width, rect.height),
    Math.sqrt(MAX_IMAGE_PIXELS / (rect.width * rect.height)));
  // Rounding both edges up can exceed the PNG budget.
  const w = Math.max(1, Math.round(rect.width * zoom));
  const h = Math.max(1, Math.min(Math.round(rect.height * zoom), Math.floor(MAX_IMAGE_PIXELS / w)));
  const ctx = new Surface(w, h);
  drawSprites(
    ctx,
    { x: rect.x, y: rect.y, zoom },
    { w, h },
    {
      chunkWidth: edge,
      chunkHeight: edge,
      worldWidth: tiles.width,
      worldHeight: tiles.height,
      surface: header.worldSurface,
      rock: header.rockLayer,
    },
    {
      types, vanilla: true, chunk: chunks(tiles, cellAt, types, rect, zoom), sheet,
      drawFramed: framedPainter(ctx, rect, zoom, tiles, sheet, types.furniture),
    },
  );
  drawDisplays(ctx, rect, zoom, wld, twld, names, sheet);
  if (!fullBright) shade(ctx, rect, zoom, tiles, cellAt, types, header.worldSurface);
  return { image: ctx, missing: [...missing] };
}
