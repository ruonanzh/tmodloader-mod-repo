import assert from "node:assert/strict";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { loadWorld } from "../tools/world/world.mjs";

const name = "Lake Fixture";
const seed = "lake-fixture-123";
const width = 4200;
const height = 1200;
const formatVersion = 279;
const worldId = 137;

function text(value) {
  const encoded = Buffer.from(value, "utf8");
  assert.ok(encoded.length < 128);
  return Buffer.concat([Buffer.from([encoded.length]), encoded]);
}

function words(...values) {
  const buffer = Buffer.alloc(values.length * 4);
  values.forEach((value, index) => buffer.writeInt32LE(value, index * 4));
  return buffer;
}

function air(count) {
  const buffer = Buffer.from([128, 0, 0]);
  buffer.writeInt16LE(count - 1, 1);
  return buffer;
}

function fixtureWorld() {
  // Version 279 with empty optional lists and default flags.
  const headerFields = Buffer.alloc(413);
  headerFields.writeInt32LE(worldId, 24);
  headerFields.writeInt32LE(height, 44);
  headerFields.writeInt32LE(width, 48);
  headerFields.writeInt32LE(123, 141);
  headerFields.writeInt32LE(321, 145);
  headerFields.writeDoubleLE(299.5, 149);
  headerFields.writeDoubleLE(484.25, 157);
  const header = Buffer.concat([text(name), text(seed), headerFields]);

  const dirt = Buffer.from([2, 0]);
  const waterWithWall = Buffer.from([12, 1, 96]);
  const torch = Buffer.from([2, 4, 18, 0, 0, 0]);
  const stone = Buffer.from([2, 1]);
  const tiles = Buffer.concat([
    dirt, waterWithWall, torch, air(height - 3),
    ...Array(width - 2).fill(air(height)),
    air(height - 1), stone,
  ]);

  const chests = Buffer.concat([
    Buffer.from([1, 0, 2, 0]), // One chest with two slots.
    words(10, 20), text("Supplies"),
    Buffer.from([3, 0]), words(2350), Buffer.from([0, 0, 0]),
  ]);
  const signs = Buffer.concat([Buffer.from([1, 0]), text("Welcome"), words(3, 4)]);
  const npcs = Buffer.concat([
    words(0), Buffer.from([1]), words(22), text("Guide"),
    Buffer.alloc(8), Buffer.from([0]), words(1, 2), Buffer.alloc(3),
  ]);
  const tileEntities = Buffer.concat([
    words(1), Buffer.from([7]), words(11), Buffer.from([10, 0, 20, 0]),
  ]);
  const sections = [
    header, tiles, chests, signs, npcs, tileEntities,
    Buffer.alloc(4), // Weighted pressure plates.
    Buffer.alloc(4), // Town manager.
    Buffer.alloc(12), // Bestiary.
    Buffer.alloc(1), // Creative powers.
    Buffer.concat([Buffer.from([1]), text(name), words(worldId)]),
  ];
  const fileFormat = Buffer.alloc(26 + sections.length * 4 + 3);
  fileFormat.writeInt32LE(formatVersion);
  fileFormat.write("relogic", 4);
  fileFormat[11] = 2;
  fileFormat.writeInt16LE(sections.length, 24);
  fileFormat.writeInt16LE(5, fileFormat.length - 3);
  fileFormat[fileFormat.length - 1] = 1 << 4; // Torches have frame data.
  let offset = fileFormat.length;
  for (const [index, section] of sections.entries()) {
    fileFormat.writeInt32LE(offset, 26 + index * 4);
    offset += section.length;
  }
  return Buffer.concat([fileFormat, ...sections]);
}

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
