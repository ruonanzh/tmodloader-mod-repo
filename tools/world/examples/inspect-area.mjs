import { readFileSync, statSync } from "node:fs";
import { basename, join } from "node:path";
import { readTwld, visitModLayer } from "../twld.mjs";

function names(table) {
  const text = readFileSync(new URL(`../../../docs/game-data/${table}.tsv`, import.meta.url), "utf8");
  return new Map(text.trimEnd().split(/\r?\n/).slice(1).map(line => {
    const [id, name, , , housing] = line.split("\t");
    return [Number(id), { name, housing: housing === "true" }];
  }));
}

const wallNames = names("walls");
const liquidNames = [null, "Water", "Lava", "Honey", "Shimmer"];

export function inspectArea(world, {
  x = Math.max(0, world.spawn.x - 12),
  y = Math.max(0, world.spawn.y - 12),
  width = Math.min(24, world.width - x),
  height = Math.min(24, world.height - y),
  limit = 10,
} = {}) {
  if (![x, y, width, height, limit].every(Number.isSafeInteger) ||
      x < 0 || y < 0 || width < 1 || height < 1 ||
      x + width > world.width || y + height > world.height || limit < 1)
    throw new RangeError("INVALID_AREA_QUERY: Use a rectangle within the world and a positive limit.");

  // Keep only the mod cells inside the selection. The streams are column-major.
  const modTiles = new Map(), modWalls = new Map();
  if (world.twld) {
    for (const [layer, cells] of [["tile", modTiles], ["wall", modWalls]]) {
      visitModLayer(world.twld.tiles, layer, (index, entry) => {
        const tx = Math.floor(index / world.height), ty = index % world.height;
        if (tx >= x && tx < x + width && ty >= y && ty < y + height)
          cells.set(index, entry.mod + "/" + entry.name);
      }, world.width * world.height);
    }
  }
  const blocks = new Map();
  const walls = new Map();
  const liquids = new Map();
  let emptyTiles = 0;
  for (let tileX = x; tileX < x + width; tileX++) {
    for (let tileY = y; tileY < y + height; tileY++) {
      const tile = world.getTile(tileX, tileY);
      const index = tileX * world.height + tileY;
      const block = modTiles.get(index) ?? tile.blockId;
      const wall = modWalls.get(index) ?? tile.wallId;
      if (block === undefined) emptyTiles++;
      else blocks.set(block, (blocks.get(block) ?? 0) + 1);
      if (wall) walls.set(wall, (walls.get(wall) ?? 0) + 1);
      if (tile.liquidAmount) {
        const type = tile.liquidType;
        const liquid = liquids.get(type) ?? { type, name: liquidNames[type] ?? null, cells: 0, amount: 0 };
        liquid.cells++;
        liquid.amount += tile.liquidAmount;
        liquids.set(type, liquid);
      }
    }
  }
  const tileNames = world.tileIds
    ? new Map(Object.entries(world.tileIds).map(([name, id]) => [id, { name }]))
    : names("tiles");
  return {
    coverage: world.coverage,
    bounds: { minX: x, maxX: x + width - 1, minY: y, maxY: y + height - 1 },
    emptyTiles,
    distinctBlockIds: blocks.size,
    blocks: mostCommon(blocks, limit).map(([key, count]) => named(key, count, tileNames)),
    distinctWallIds: walls.size,
    walls: mostCommon(walls, limit).map(([key, count]) => ({
      ...named(key, count, wallNames), housing: wallNames.get(key)?.housing ?? null,
    })),
    liquids: Array.from(liquids.values()).sort((a, b) => a.type - b.type),
  };
}

function named(key, count, table) {
  return typeof key === "string"
    ? { id: null, name: key, count }
    : { id: key, name: table.get(key)?.name ?? null, count };
}

function mostCommon(counts, limit) {
  return [...counts].sort(([a, n], [b, m]) => {
    if (n !== m) return m - n;
    if (typeof a !== typeof b) return typeof a === "number" ? -1 : 1;
    return a < b ? -1 : a > b ? 1 : 0;
  }).slice(0, limit);
}

export async function readAreaSource(path) {
  const coverage = { vanilla: true, moddedTiles: true, moddedWalls: true, moddedItems: false };
  if (basename(path) !== "project.world.json") {
    const { loadWorld } = await import("../world.mjs");
    const world = await loadWorld(path);
    if (!statSync(path).isDirectory()) return world;
    const sidecar = join(path, "world.twld");
    const info = statSync(sidecar, { throwIfNoEntry: false });
    if (!info) return world;
    if (!info.isFile()) throw new Error("Expected a regular .twld file");
    return { ...world, twld: readTwld(readFileSync(sidecar)), coverage };
  }
  const { open } = await import("../edit.mjs");
  const { wld, twld } = await open(path);
  const { header, worldTiles: { tiles } } = wld;
  return {
    width: tiles.width, height: tiles.height,
    spawn: { x: header.spawnTileX, y: header.spawnTileY },
    getTile: tiles.getTile.bind(tiles), twld, coverage,
  };
}

if (import.meta.main) {
  const [, , path, ...rectangle] = process.argv;
  if (!path || ![0, 4].includes(rectangle.length))
    throw new Error("USAGE: node inspect-area.mjs <candidate-directory|world.wld|project.world.json> [x y width height]");
  const [x, y, width, height] = rectangle.map(Number);
  console.log(JSON.stringify(inspectArea(await readAreaSource(path), { x, y, width, height })));
}
