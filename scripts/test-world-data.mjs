import assert from "node:assert/strict";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { loadWorld } from "../tools/world/world.mjs";

import { fixtureWorld, formatVersion, height, name, seed, width } from "./fixtures/world.mjs";

async function makeDirectory(t) {
  const directory = await mkdtemp(join(tmpdir(), "world-data-"));
  t.after(() => rm(directory, { recursive: true, force: true }));
  return directory;
}

test("reads a candidate's vanilla world without changing the saves", async (t) => {
  const directory = await makeDirectory(t);
  const worldPath = join(directory, "world.wld");
  const sidecarPath = join(directory, "world.twld");
  const bytes = fixtureWorld();
  await writeFile(worldPath, bytes);
  await writeFile(sidecarPath, "Opaque sidecar");

  const world = await loadWorld(directory);
  assert.equal(world.name, name);
  assert.equal(world.seed, seed);
  assert.deepEqual([world.width, world.height], [width, height]);
  assert.deepEqual(world.spawn, { x: 123, y: 321 });
  assert.equal(world.surface, 299.5);
  assert.equal(world.rockLayer, 484.25);
  assert.equal(world.raw.fileFormatHeader.version, formatVersion);
  assert.equal(world.chests, world.raw.chests.chests);
  assert.equal(world.signs, world.raw.signs.signs);
  assert.equal(world.npcs, world.raw.NPCs.townNPCs);
  assert.equal(world.tileEntities, world.raw.tileEntities.entities);
  assert.deepEqual(world.chests[0], {
    name: "Supplies",
    position: { x: 10, y: 20 },
    items: [{ id: world.itemIds.RecallPotion, stack: 3, prefix: 0 }, null],
  });
  assert.deepEqual(world.signs[0], { text: "Welcome", position: { x: 3, y: 4 } });
  assert.equal(world.npcs[0].name, "Guide");
  assert.equal(world.tileEntities[0].id, 11);
  assert.equal(world.tileIds.LivingWood, 191);
  assert.deepEqual(world.coverage, { vanilla: true, moddedTiles: false, moddedItems: false });
  assert.deepEqual(world.getTile(0, 0), { blockId: world.tileIds.Dirt });
  assert.deepEqual(world.getTile(0, 1), { wallId: 1, liquidAmount: 96, liquidType: 1 });
  assert.deepEqual(world.getTile(0, 2), { blockId: world.tileIds.Torches, frameX: 18 });
  assert.deepEqual(world.getTile(1, 0), {});
  assert.deepEqual(world.getTile(width - 1, height - 1), { blockId: world.tileIds.Stone });
  for (const [x, y] of [[-1, 0], [0, -1], [width, 0], [0, height], [0.5, 0], [0, NaN]]) {
    assert.throws(() => world.getTile(x, y), RangeError);
  }
  assert.deepEqual(await readFile(worldPath), bytes);
  assert.equal(await readFile(sidecarPath, "utf8"), "Opaque sidecar");
});

test("reports invalid files and leaves candidate selection explicit", async (t) => {
  const directory = await makeDirectory(t);
  const wrongExtension = join(directory, "world.twld");
  const badSave = join(directory, "Broken.WLD");
  await writeFile(wrongExtension, "sidecar");
  await writeFile(badSave, "not a world");

  await assert.rejects(loadWorld(wrongExtension), /\.wld/i);
  await assert.rejects(loadWorld(badSave), /invalid/i);
  await assert.rejects(loadWorld(directory), { code: "ENOENT" });
  await assert.rejects(loadWorld(""), TypeError);
});
