import { join, resolve } from "node:path";
import { loadWorld } from "./world.mjs";

const layers = new Set(["tile", "wall", "liquid"]);

function checkLayer(layer) {
  if (!layers.has(layer)) throw new TypeError("Expected tile, wall, or liquid edit layer");
}

/** Open the working world and queue one batch of edits for native save and verification. */
export async function openWorldEditor(manifestPath, { tmlDir, artifact } = {}) {
  if (typeof manifestPath !== "string" || !manifestPath.trim()) {
    throw new TypeError("Expected a project.world.json path");
  }
  manifestPath = resolve(manifestPath);
  const { readEditProject, saveWorldEdits } = await import("./edit-store.mjs");
  const { manifest, working } = readEditProject(manifestPath);
  const world = await loadWorld(join(working, "world.wld"));
  if (manifest.width !== world.width || manifest.height !== world.height || String(manifest.seed) !== world.seed) {
    throw new Error("The world dimensions or seed do not match the project manifest");
  }
  const { width: worldWidth, height: worldHeight, getTile, tileIds, wallIds } = world;
  const catalogs = {
    tile: { byKey: tileIds, ids: new Set(Object.values(tileIds)) },
    wall: { byKey: wallIds, ids: new Set(Object.values(wallIds)) },
  };
  const operations = [];
  let state = "open";

  function checkOpen() {
    if (state === "saving") throw new Error("World editor is already saving");
    if (state === "saved") throw new Error("World editor has already saved");
  }

  function enqueue(layer, id, x, y, width, height, amount) {
    checkOpen();
    if (
      ![x, y, width, height].every(Number.isSafeInteger) ||
      x < 1 || y < 1 || width < 1 || height < 1 ||
      width >= worldWidth - x || height >= worldHeight - y
    ) {
      throw new RangeError("Expected a positive integer rectangle within editable world bounds");
    }
    const operation = { layer, id, x, y, width, height };
    if (amount !== undefined) operation.amount = amount;
    operations.push(operation);
  }

  function fillLiquid(x, y, width, height, id, amount) {
    if (!Number.isInteger(id) || id < 1 || id > 4) throw new RangeError("Expected a liquid ID from 1 to 4");
    if (!Number.isInteger(amount) || amount < 1 || amount > 255) {
      throw new RangeError("Expected a liquid amount from 1 to 255");
    }
    enqueue("liquid", id, x, y, width, height, amount);
  }

  function fill(layer, idOrKey, x, y, width, height, amount) {
    checkLayer(layer);
    if (layer === "liquid") {
      fillLiquid(x, y, width, height, idOrKey, amount === undefined ? 255 : amount);
      return;
    }
    if (amount !== undefined) throw new TypeError("Amount applies to liquid fills only");
    const { byKey, ids } = catalogs[layer];
    const id = typeof idOrKey === "string" && Object.hasOwn(byKey, idOrKey) ? byKey[idOrKey] : idOrKey;
    if (!ids.has(id)) throw new RangeError(`Expected a vanilla ${layer} ID or key`);
    enqueue(layer, id, x, y, width, height);
  }

  function clear(layer, x, y, width, height) {
    checkLayer(layer);
    enqueue(layer, null, x, y, width, height);
  }

  async function save() {
    checkOpen();
    if (operations.length === 0) throw new Error("No world edits queued");
    state = "saving";
    try {
      const result = await saveWorldEdits({ manifestPath, tmlDir, artifact, operations });
      state = "saved";
      return result;
    } catch (error) {
      state = "open";
      throw error;
    }
  }

  return {
    world,
    getTile,
    setTile: (x, y, idOrKey) => fill("tile", idOrKey, x, y, 1, 1),
    clearTile: (x, y) => clear("tile", x, y, 1, 1),
    setWall: (x, y, idOrKey) => fill("wall", idOrKey, x, y, 1, 1),
    clearWall: (x, y) => clear("wall", x, y, 1, 1),
    setLiquid: (x, y, id, amount) => fillLiquid(x, y, 1, 1, id, amount),
    fill,
    clear,
    save,
  };
}
