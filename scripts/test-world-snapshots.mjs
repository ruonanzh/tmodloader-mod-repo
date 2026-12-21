import test from "node:test";
import assert from "node:assert/strict";
import {
  compareWorlds,
  checkSnapshot,
} from "../tools/headless-test/world-snapshot.ts";

const item = { slot: 2, type: 2350, key: "RecallPotion", stack: 3, prefix: 0 };
const chest = (x, items = []) => ({
  x,
  y: 18,
  type: 21,
  style: 1,
  capacity: 40,
  items,
});
const snapshot = {
  run: "A",
  seed: 12,
  width: 80,
  height: 60,
  mode: 0,
  tiles: { Stone: 50, Dirt: 4 },
  flags: { hardMode: false },
  chests: [chest(4, [item]), chest(1), chest(8)],
};

test("match chests by coordinates, compare slots, flags and tile counts", () => {
  const changed = {
    ...snapshot,
    run: "B",
    tiles: { Stone: 49, ClayBlock: 5 },
    flags: { hardMode: true },
    chests: [chest(8), chest(4, [item, { ...item, slot: 5 }]), chest(9)],
  };
  const diff = compareWorlds(snapshot, changed);
  assert.deepEqual(diff.tiles, { Stone: -1, ClayBlock: 5, Dirt: -4 });
  assert.deepEqual(diff.flags.hardMode, { before: false, after: true });
  assert.deepEqual(diff.chests.added, [[9, 18]]);
  assert.deepEqual(diff.chests.removed, [[1, 18]]);
  assert.deepEqual(diff.chests.changed, [{ x: 4, y: 18, slots: [5] }]);
});

test("style, prefix and stack changes count even when item type stays the same", () => {
  for (const change of [{ prefix: 2 }, { stack: 4 }]) {
    const modified = structuredClone(snapshot);
    Object.assign(modified.chests[0].items[0], change);
    assert.deepEqual(
      compareWorlds(snapshot, modified).chests.changed[0].slots,
      [2],
    );
  }
  const modified = structuredClone(snapshot);
  modified.chests[0].style = 2;
  assert.equal(compareWorlds(snapshot, modified).chests.changed.length, 1);
});

test("reject stale observations, duplicate chests and incompatible comparisons", () => {
  checkSnapshot(snapshot, "A");
  assert.throws(() => checkSnapshot(snapshot, "B"));
  assert.throws(() =>
    checkSnapshot({ ...snapshot, chests: [chest(1), chest(1)] }, "A"),
  );
  for (const key of ["seed", "width", "height", "mode"])
    assert.throws(() => compareWorlds(snapshot, { ...snapshot, [key]: 73 }));
});
