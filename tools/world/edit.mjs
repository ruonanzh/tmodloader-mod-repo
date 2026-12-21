import { readFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { loadWorld } from "./world.mjs";
import { makeEditRules } from "./edit-rules.mjs";
import { protectedCells } from "./viewer/draft.mjs";
import { TileFlag } from "./viewer/tile-flags.mjs";

const fields = ["blockId", "wallId", "liquidType", "liquidAmount"];
const layerMasks = new Map([["tile", 1], ["wall", 2], ["liquid", 4]]);
const blockProperties = ["frameX", "frameY", "blockColor", "slope", "actuator", "actuated", "invisibleBlock", "fullBrightBlock"];
const wallProperties = ["wallColor", "invisibleWall", "fullBrightWall"];

const ordinaryCandidates = (await readFile(new URL("../../docs/game-data/tiles.tsv", import.meta.url), "utf8"))
  .trimEnd().split(/\r?\n/).slice(1)
  .map((line) => line.split("\t"))
  .filter(([, , , , solid, frameImportant]) => solid === "true" && frameImportant === "false")
  .map(([id]) => Number(id));
const unchanged = -2;
const absent = -1;
const pageSize = 1024;

/** Open the working world for reading and persistent edits. */
export async function openWorld(manifestPath, { tmlDir, artifact, nativeProtection, signal } = {}) {
  if (typeof manifestPath !== "string" || !manifestPath.trim()) {
    throw new TypeError("Expected a project.world.json path");
  }
  manifestPath = resolve(manifestPath);
  const { readEditProject, readProtectedIndex, saveWorldEdits } = await import("./edit-store.mjs");
  const { manifest, working, revision: baseRevision } = readEditProject(manifestPath);
  const world = await loadWorld(join(working, "world.wld"));
  const { width, height } = world;
  if (manifest.width !== width || manifest.height !== height || String(manifest.seed) !== world.seed) {
    throw new Error("The world dimensions or seed do not match the project manifest");
  }

  const tiles = world.raw.worldTiles.tiles;
  const wallIds = new Set(Object.values(world.wallIds));
  const rules = makeEditRules(ordinaryCandidates, wallIds);
  const blockIds = new Set([...rules.ordinaryTiles].filter((id) => !rules.fallingTiles.has(id)));
  const nativeMasks = (nativeProtection || manifest.target)
    ? await readProtectedIndex({ manifestPath, tmlDir, artifact, baseRevision, signal })
    : undefined;
  const protectedAt = protectedCells(tiles, { ...world, entities: world.tileEntities });
  const pages = new Map();
  let dirtyCells = 0;
  let state = "open";

  function checkOpen() {
    if (state === "saving") throw new Error("World editor is already saving");
    if (state === "saved") throw new Error("World editor has already saved");
  }

  function checkRectangle(x, y, w, h) {
    checkOpen();
    if (![x, y, w, h].every(Number.isSafeInteger) || x < 1 || y < 1 || w < 1 || h < 1 ||
        w >= width - x || h >= height - y) {
      throw new RangeError("Expected a positive integer rectangle within editable world bounds");
    }
  }

  function canEdit(x, y, layer) {
    const mask = layerMasks.get(layer);
    if (!mask) throw new TypeError("Expected tile, wall, or liquid edit layer");
    if (!Number.isInteger(x) || !Number.isInteger(y) || x < 1 || y < 1 || x >= width - 1 || y >= height - 1) return false;
    const index = tiles.index(x, y);
    if (nativeMasks) return (nativeMasks[index] & mask) === 0;

    const blockAt = (i) => tiles.hasBlock(i) ? tiles.blockId[i] : absent;
    const complex = (id) => id !== absent && !rules.ordinaryTiles.has(id);
    if (protectedAt.has(index) || complex(blockAt(index)) ||
        (tiles.wallId[index] !== 0 && !wallIds.has(tiles.wallId[index]))) return false;
    if (layer !== "tile") return true;
    const above = blockAt(index - 1);
    return (tiles.flags[index] & (TileFlag.ACTUATOR | TileFlag.ACTUATED)) === 0 &&
      !complex(above) && !rules.fallingTiles.has(above) &&
      !rules.anchorTop.has(blockAt(index + 1)) &&
      !rules.anchorRight.has(blockAt(index - height)) &&
      !rules.anchorLeft.has(blockAt(index + height));
  }

  function getTile(x, y) {
    const tile = world.getTile(x, y);
    const index = tiles.index(x, y);
    const page = pages.get(Math.floor(index / pageSize));
    if (!page) return tile;
    const offset = (index % pageSize) * fields.length;
    for (let field = 0; field < fields.length; field++) {
      const value = page.values[offset + field];
      if (value === absent) delete tile[fields[field]];
      else if (value !== unchanged) tile[fields[field]] = value;
    }
    if (page.values[offset] === absent) for (const key of blockProperties) delete tile[key];
    if (page.values[offset] >= 0) {
      delete tile.frameX;
      delete tile.frameY;
    }
    if (page.values[offset + 1] === absent) for (const key of wallProperties) delete tile[key];
    return tile;
  }

  function apply(x, y, block, wall, type, amount) {
    const index = tiles.index(x, y);
    const pageIndex = Math.floor(index / pageSize);
    const offset = (index % pageSize) * fields.length;
    let page = pages.get(pageIndex);
    const blockBefore = tiles.hasBlock(index) ? tiles.blockId[index] : absent;
    const wallBefore = tiles.wallId[index] || absent;
    const typeBefore = tiles.liquidAmount[index] ? tiles.liquidType[index] : absent;
    const amountBefore = tiles.liquidAmount[index] || absent;
    const priorBlock = page ? page.values[offset] : unchanged;
    const priorWall = page ? page.values[offset + 1] : unchanged;
    const priorType = page ? page.values[offset + 2] : unchanged;
    const priorAmount = page ? page.values[offset + 3] : unchanged;

    if (block === unchanged) block = priorBlock;
    else if (block === blockBefore) block = unchanged;
    if (wall === unchanged) wall = priorWall;
    else if (wall === wallBefore) wall = unchanged;

    const editsLiquid = type !== unchanged || amount !== unchanged;
    if (editsLiquid) {
      if (type === absent || amount === absent) {
        type = absent;
        amount = absent;
      } else {
        if (type === unchanged) type = priorType === unchanged ? typeBefore : priorType;
        if (amount === unchanged) amount = priorAmount === unchanged ? amountBefore : priorAmount;
        if (type === absent || amount === absent) {
          throw new RangeError("A new liquid requires both liquidType and liquidAmount");
        }
      }
      if (type === typeBefore && amount === amountBefore) {
        type = unchanged;
        amount = unchanged;
      }
    } else {
      type = priorType;
      amount = priorAmount;
    }

    const wasDirty = priorBlock !== unchanged || priorWall !== unchanged || priorType !== unchanged;
    const isDirty = block !== unchanged || wall !== unchanged || type !== unchanged;
    if (!wasDirty && !isDirty) return;
    if (!page) {
      page = { values: new Int32Array(pageSize * fields.length).fill(unchanged), count: 0 };
      pages.set(pageIndex, page);
    }
    page.values[offset] = block;
    page.values[offset + 1] = wall;
    page.values[offset + 2] = type;
    page.values[offset + 3] = amount;
    const delta = Number(isDirty) - Number(wasDirty);
    page.count += delta;
    dirtyCells += delta;
    if (page.count === 0) pages.delete(pageIndex);
  }

  function checkLiquid(type, amount) {
    if (type !== unchanged && type !== absent && (!Number.isInteger(type) || type < 1 || type > 4)) {
      throw new RangeError("Expected a liquid ID from 1 to 4");
    }
    if (amount !== unchanged && amount !== absent && (!Number.isInteger(amount) || amount < 1 || amount > 255)) {
      throw new RangeError("Expected a liquid amount from 1 to 255");
    }
  }

  function checkProtection(layer, x, y) {
    if (nativeMasks && !canEdit(x, y, layer)) {
      throw new Error(`Protected ${layer} at (${x}, ${y})`);
    }
  }

  function setTile(x, y, patch) {
    checkRectangle(x, y, 1, 1);
    if (!patch || ![null, Object.prototype].includes(Object.getPrototypeOf(patch))) {
      throw new TypeError("Expected a tile patch object");
    }
    for (const key of Reflect.ownKeys(patch)) {
      if (!fields.includes(key)) throw new TypeError(`Unsupported tile patch field: ${String(key)}`);
    }
    const { blockId, wallId, liquidType, liquidAmount } = patch;
    if (Object.hasOwn(patch, "blockId") && blockId !== null && !blockIds.has(blockId)) {
      throw new RangeError("Expected a vanilla blockId or null");
    }
    if (Object.hasOwn(patch, "wallId") && wallId !== null && !wallIds.has(wallId)) {
      throw new RangeError("Expected a vanilla wallId or null");
    }
    for (const field of ["liquidType", "liquidAmount"]) {
      if (Object.hasOwn(patch, field) && (!Number.isInteger(patch[field]) || patch[field] < 1) && patch[field] !== null) {
        throw new RangeError(`Expected a positive integer or null for ${field}`);
      }
    }
    const encode = (value) => value === undefined ? unchanged : value === null ? absent : value;
    const type = encode(liquidType);
    const amount = encode(liquidAmount);
    checkLiquid(type, amount);
    if ((type === absent && amount > 0) || (amount === absent && type > 0)) {
      throw new RangeError("A liquid clear cannot include a positive type or amount");
    }
    if (blockId !== undefined) checkProtection("tile", x, y);
    if (wallId !== undefined) checkProtection("wall", x, y);
    if (type !== unchanged || amount !== unchanged) checkProtection("liquid", x, y);
    apply(x, y, encode(blockId), encode(wallId), type, amount);
  }

  function rectangle(layer, x, y, w, h, id, amount = unchanged) {
    checkRectangle(x, y, w, h);
    const block = layer === "tile" ? id : unchanged;
    const wall = layer === "wall" ? id : unchanged;
    const type = layer === "liquid" ? id : unchanged;
    if (nativeMasks) {
      for (let column = x; column < x + w; column++) {
        for (let row = y; row < y + h; row++) checkProtection(layer, column, row);
      }
    }
    for (let column = x; column < x + w; column++) {
      for (let row = y; row < y + h; row++) apply(column, row, block, wall, type, amount);
    }
  }

  function fill(layer, idOrKey, x, y, w, h, amount) {
    if (!layerMasks.has(layer)) throw new TypeError("Expected tile, wall, or liquid edit layer");
    if (layer === "liquid") {
      if (amount === undefined) amount = 255;
      checkLiquid(idOrKey, amount);
      if (idOrKey < 1 || amount < 1) throw new RangeError("Expected a valid liquid ID and liquid amount");
      rectangle(layer, x, y, w, h, idOrKey, amount);
      return;
    }
    if (amount !== undefined) throw new TypeError("Amount applies to liquid fills only");
    const keys = layer === "tile" ? world.tileIds : world.wallIds;
    const ids = layer === "tile" ? blockIds : wallIds;
    const id = typeof idOrKey === "string" && Object.hasOwn(keys, idOrKey) ? keys[idOrKey] : idOrKey;
    if (!ids.has(id)) throw new RangeError(`Expected a vanilla ${layer} ID or key`);
    rectangle(layer, x, y, w, h, id);
  }

  function clear(layer, x, y, w, h) {
    if (!layerMasks.has(layer)) throw new TypeError("Expected tile, wall, or liquid edit layer");
    rectangle(layer, x, y, w, h, absent);
  }

  function* changes() {
    const pageIndices = [...pages.keys()].sort((a, b) => a - b);
    for (const pageIndex of pageIndices) {
      const { values } = pages.get(pageIndex);
      for (let offset = 0; offset < values.length; offset += fields.length) {
        if (values[offset] === unchanged && values[offset + 1] === unchanged && values[offset + 2] === unchanged) continue;
        const index = pageIndex * pageSize + offset / fields.length;
        const change = { x: Math.floor(index / height), y: index % height };
        for (let field = 0; field < fields.length; field++) {
          const value = values[offset + field];
          if (value !== unchanged) change[fields[field]] = value === absent ? null : value;
        }
        yield change;
      }
    }
  }

  async function save() {
    checkOpen();
    if (dirtyCells === 0) throw new Error("No world edits queued");
    state = "saving";
    try {
      const result = await saveWorldEdits({ manifestPath, tmlDir, artifact, baseRevision, signal, patch: { count: dirtyCells, [Symbol.iterator]: changes } });
      state = "saved";
      return result;
    } catch (error) {
      state = "open";
      throw error;
    }
  }

  return {
    ...world,
    getTile,
    canEdit,
    setTile,
    fill,
    clear,
    save,
  };
}
