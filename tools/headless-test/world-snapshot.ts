import assert from "node:assert/strict";
import { isDeepStrictEqual } from "node:util";

type Chest = {
  x: number;
  y: number;
  capacity: number;
  items: { slot: number }[];
};
export type Snapshot = {
  run: string;
  seed: number;
  width: number;
  height: number;
  mode: number;
  tiles: Record<string, number>;
  flags: Record<string, boolean>;
  chests: Chest[];
};

const position = (c: Chest) => [c.x, c.y];
const index = (s: Snapshot) =>
  new Map(s.chests.map((c) => [position(c).join(","), c]));

export function checkSnapshot(s: Snapshot, run: string) {
  assert.equal(s.run, run);
  for (const n of [s.width, s.height, s.seed, s.mode])
    assert.ok(Number.isInteger(n));
  assert.ok(s.width > 0 && s.height > 0);
  assert.ok(Object.keys(s.tiles).length && Object.keys(s.flags).length);
  assert.equal(index(s).size, s.chests.length, "Duplicate chest coordinates");
  for (const chest of s.chests) {
    assert.ok(Number.isInteger(chest.x) && chest.x >= 0 && chest.x < s.width);
    assert.ok(Number.isInteger(chest.y) && chest.y >= 0 && chest.y < s.height);
    assert.equal(
      new Set(chest.items.map((i) => i.slot)).size,
      chest.items.length,
    );
    for (const item of chest.items)
      assert.ok(
        Number.isInteger(item.slot) &&
          item.slot >= 0 &&
          item.slot < chest.capacity,
      );
  }
}

export function compareWorlds(before: Snapshot, after: Snapshot) {
  for (const field of ["seed", "width", "height", "mode"] as const)
    assert.equal(before[field], after[field], "Incompatible world " + field);
  const tiles: Record<string, number> = {};
  for (const key of new Set([
    ...Object.keys(before.tiles),
    ...Object.keys(after.tiles),
  ])) {
    const delta = (after.tiles[key] ?? 0) - (before.tiles[key] ?? 0);
    if (delta) tiles[key] = delta;
  }
  const flags = Object.fromEntries(
    Object.keys(before.flags)
      .filter((key) => before.flags[key] !== after.flags[key])
      .map((key) => [
        key,
        { before: before.flags[key], after: after.flags[key] },
      ]),
  );
  const a = index(before),
    b = index(after);
  const changed = [];
  for (const [key, left] of a) {
    const right = b.get(key);
    if (!right || isDeepStrictEqual(left, right)) continue;
    const slots = new Set([...left.items, ...right.items].map((i) => i.slot));
    changed.push({
      x: left.x,
      y: left.y,
      slots: [...slots]
        .filter(
          (slot) =>
            !isDeepStrictEqual(
              left.items.find((i) => i.slot === slot),
              right.items.find((i) => i.slot === slot),
            ),
        )
        .sort((a, b) => a - b),
    });
  }
  return {
    tiles,
    flags,
    chests: {
      added: [...b].filter(([key]) => !a.has(key)).map(([, c]) => position(c)),
      removed: [...a]
        .filter(([key]) => !b.has(key))
        .map(([, c]) => position(c)),
      changed,
    },
  };
}
