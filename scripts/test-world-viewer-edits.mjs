import assert from "node:assert/strict";
import test from "node:test";
import { createDraft, protectedCells } from "../tools/world/viewer/draft.mjs";

function setup() {
  const tiles = { width: 12, height: 12, index: (x, y) => x * 12 + y };
  for (const field of ["blockId", "frameX", "frameY", "blockColor", "wallId", "wallColor", "liquidAmount", "liquidType", "flags"]) {
    tiles[field] = new Uint16Array(144);
  }
  const rules = { ordinaryTiles: new Set([0, 1, 53]), fallingTiles: new Set([53]), walls: new Set([1]) };
  const protectedAt = protectedCells(tiles, { signs: [{ position: { x: 6, y: 6 } }] });
  return { tiles, edit: createDraft(tiles, rules, protectedAt) };
}
const rect = (x, y, width = 1, height = 1) => ({ x, y, width, height });

test("paints incrementally and restores a whole stroke on undo and redo", () => {
  const { tiles, edit } = setup();
  const operation = { ...rect(2, 3), layer: "tile", id: 0 };
  edit("begin");
  assert.deepEqual(edit("paint", operation).rects, [rect(2, 3)]);
  assert.deepEqual(edit("paint", { ...operation, x: 3 }).rects, [rect(3, 3)]);
  edit("end");
  assert.equal(tiles.flags[tiles.index(2, 3)], 1);
  assert.deepEqual(edit("draft").operations, [{ ...operation, width: 2 }]);
  assert.deepEqual(edit("undo").rects, [rect(2, 3, 2)]);
  assert.equal(tiles.flags[tiles.index(2, 3)], 0);
  assert.equal(edit("redo").dirty, true);
  assert.equal(edit("reset").dirty, false);
  assert.deepEqual(edit("draft").operations, []);
});

test("rejects a rectangle atomically when it includes a protected cell", () => {
  const { tiles, edit } = setup();
  assert.throws(() => edit("paint", { ...rect(5, 5, 2, 2), layer: "wall", id: 1 }), /Protected world cell/);
  assert.equal(tiles.wallId[tiles.index(5, 5)], 0);
  assert.throws(() => edit("paint", { ...rect(3, 3), layer: "tile", id: 53 }), /material ID/);
  tiles.flags[tiles.index(2, 2)] = 1;
  tiles.blockId[tiles.index(2, 2)] = 53;
  assert.throws(() => edit("paint", { ...rect(2, 3), layer: "tile", id: 1 }), /Protected foreground/);
});

test("fills and erases layers and prevents liquid placement inside foreground", () => {
  const { tiles, edit } = setup();
  const area = rect(2, 3, 2, 2);
  const tile = { ...area, layer: "tile", id: 1 };
  const i = tiles.index(2, 3);
  edit("paint", tile);
  edit("paint", { ...area, layer: "wall", id: 1 });
  assert.throws(() => edit("paint", { ...area, layer: "liquid", id: 2, amount: 128 }), /open cell/);
  edit("paint", { ...tile, id: null });
  edit("paint", { ...area, layer: "liquid", id: 2, amount: 128 });
  assert.equal(tiles.wallId[i], 1);
  assert.equal(tiles.liquidAmount[i], 128);
  assert.equal(tiles.liquidType[i], 2);
  assert.equal(edit("draft").operations.length, 2);
  edit("paint", { ...area, layer: "liquid", id: null });
  assert.equal(tiles.liquidAmount[i], 0);
});

test("restores a painted sloped tile after erasing and painting its original material", () => {
  const { tiles, edit } = setup();
  const i = tiles.index(2, 3);
  const flags = 1 | (1 << 1) | (1 << 7) | (2 << 11);
  tiles.flags[i] = flags;
  tiles.blockId[i] = 1;
  tiles.blockColor[i] = 4;
  const operation = { ...rect(2, 3), layer: "tile", id: null };
  edit("paint", operation);
  assert.equal(tiles.flags[i], 1 << 1);
  assert.equal(tiles.blockColor[i], 0);
  assert.equal(edit("paint", { ...operation, id: 1 }).dirty, false);
  assert.equal(tiles.flags[i], flags);
  assert.equal(tiles.blockColor[i], 4);
  assert.deepEqual(edit("draft").operations, []);
});

test("reports a draft too fragmented to save and keeps the stroke undoable", () => {
  const width = 520;
  const height = 4;
  const tiles = { width, height, index: (x, y) => x * height + y };
  for (const field of ["blockId", "frameX", "frameY", "blockColor", "wallId", "wallColor", "liquidAmount", "liquidType", "flags"]) {
    tiles[field] = new Uint16Array(width * height);
  }
  const edit = createDraft(tiles, { ordinaryTiles: new Set([0]), fallingTiles: new Set(), walls: new Set([1]) });
  edit("begin");
  for (let x = 1; x <= 513; x += 2) edit("paint", { ...rect(x, 1), layer: "wall", id: 1 });
  edit("end");
  assert.throws(() => edit("draft"), /256 edit rectangles/);
  const rolledBack = edit("undo");
  assert.equal(rolledBack.rects.length, 257);
  assert.equal(rolledBack.dirty, false);
  assert.equal(rolledBack.canUndo, false);
  assert.equal(tiles.wallId.some(Boolean), false);
});
