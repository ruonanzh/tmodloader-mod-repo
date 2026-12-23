import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { test } from "node:test";
import { gzipSync, gunzipSync } from "node:zlib";
import { readTwld, readWld, writeTwld, writeWld } from "../tools/world/codec.mjs";
import { TileFlag } from "../tools/world/viewer/tile-flags.mjs";
import { fixtureWorld } from "./fixtures/world.mjs";

const fixtureDirectory = process.env.WORLD_CODEC_FIXTURES;
const asBuffer = (bytes) => Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength);

// The on-disk fixture writes explicit NBT types, including a noncanonical NaN in a list.
const namedCompound = Buffer.from(
  "0a0005776f726c64030005636f756e74000000070b0004696e74730000000200000001ffffffff" +
  "0c00056c6f6e6773000000017fffffffffffffff090006666c6f61747305000000017fa12345" +
  "0a00086d657461646174610800095f5f70726f746f5f5f0001760000",
  "hex",
);

test("TWLD preserves data types, gzip metadata, field order and NaN bits", () => {
  const input = gzipSync(namedCompound);
  input.writeUInt32LE(1234, 4);
  input[9] = 3;
  const read = readTwld(input);
  assert.equal(read.count, 7);
  assert.deepEqual(read.ints, new Int32Array([1, -1]));
  assert.deepEqual(read.longs, new BigInt64Array([9223372036854775807n]));
  assert.equal(Object.getOwnPropertyDescriptor(read.metadata, "__proto__").value, "v");
  assert.ok(Number.isNaN(read.floats[0]));
  assert.deepEqual(asBuffer(writeTwld(read)), input);
  read.count = 8;
  read.ints[0] = 42;
  const result = asBuffer(writeTwld(read));
  assert.deepEqual(result.subarray(0, 10), input.subarray(0, 10));
  assert.ok(gunzipSync(result).includes(Buffer.from("7fa12345", "hex")));
  assert.deepEqual(readTwld(result), read);
});

test("TWLD bounds typed data and rejects edits without an encodable type", () => {
  assert.throws(() => readTwld(gzipSync(namedCompound.subarray(0, -1))), /NBT.*length/i);
  assert.throws(() => readTwld(gzipSync(Buffer.from("0a00000900016c03ffffffff00", "hex"))), /list length/i);
  const nested = Buffer.concat([
    Buffer.from("0a0000", "hex"),
    Buffer.from("0a000161".repeat(150), "hex"),
    Buffer.alloc(151),
  ]);
  assert.throws(() => readTwld(gzipSync(nested)), /nesting/i);
  const read = readTwld(gzipSync(namedCompound));
  read.count = 2 ** 31;
  assert.throws(() => writeTwld(read), /NBT.*int/i);
  read.count = 7;
  read.added = "missing type";
  assert.throws(() => writeTwld(read), /type metadata/i);
  delete read.added;
  read.metadata = {};
  assert.throws(() => writeTwld(read), /type metadata/i);
});

test("TWLD preserves an optional gzip filename and its header checksum", () => {
  const gzip = gzipSync(namedCompound);
  const header = Buffer.from(gzip.subarray(0, 10));
  header[3] = 10;
  const filename = Buffer.from("world.twld\0");
  // CRC32 of the header and filename, least-significant two bytes.
  const crc = Buffer.alloc(2);
  let sum = -1;
  for (const byte of Buffer.concat([header, filename])) {
    sum ^= byte;
    for (let bit = 0; bit < 8; bit++) sum = (sum >>> 1) ^ (0xedb88320 & -(sum & 1));
  }
  crc.writeUInt16LE(~sum & 0xffff);
  const input = Buffer.concat([header, filename, crc, gzip.subarray(10)]);
  const root = readTwld(input);
  assert.deepEqual(asBuffer(writeTwld(root)), input);
  root.count = 12;
  const edited = asBuffer(writeTwld(root));
  assert.deepEqual(edited.subarray(0, 10 + filename.length + crc.length), input.subarray(0, 10 + filename.length + crc.length));
  assert.equal(readTwld(edited).count, 12);
});

test("WLD preserves format metadata and splits edited tiles out of original runs", async () => {
  const width = 4200;
  const height = 1200;
  const format = Buffer.alloc(69);
  format.writeInt32LE(194);
  format.write("relogic", 4);
  format[11] = 2;
  format.writeUInt32LE(11, 12);
  format.writeBigUInt64LE(0x200000000n, 16);
  format.writeInt16LE(10, 24);
  format.writeUInt16LE(1, 66);
  const header = Buffer.alloc(341);
  header.writeInt32LE(41, 26);
  header.writeInt32LE(height, 46);
  header.writeInt32LE(width, 50);
  const tileBytes = Buffer.alloc((width - 1) * 3 + 7);
  // Three Dirt tiles use a two-byte RLE count even though one byte would suffice.
  tileBytes.set([0x82, 0, 2, 0, 0x80, 0xac, 0x04]);
  for (let x = 1; x < width; x++) {
    const offset = 7 + (x - 1) * 3;
    tileBytes[offset] = 0x80;
    tileBytes.writeInt16LE(height - 1, offset + 1);
  }
  const chests = Buffer.from([0, 0, 40, 0]);
  const footer = Buffer.from([1, 0, 41, 0, 0, 0]);
  const sections = [header, tileBytes, chests, Buffer.alloc(2), Buffer.alloc(2),
    Buffer.alloc(4), Buffer.alloc(4), Buffer.alloc(4), footer];
  let offset = format.length;
  for (const [index, section] of sections.entries()) {
    format.writeInt32LE(offset, 26 + index * 4);
    offset += section.length;
  }
  const bytes = Buffer.concat([format, ...sections]);
  const raw = await readWld(bytes);
  assert.equal(raw.fileFormatHeader.favorite, false);
  assert.ok(asBuffer(writeWld(raw)).equals(bytes));
  raw.worldTiles.tiles.setTile(0, 1, { blockId: 0, wireRed: true });
  raw.fileFormatHeader.favorite = true;
  const output = asBuffer(writeWld(raw));
  assert.equal(output.readBigUInt64LE(16), 0x200000001n);
  const reread = await readWld(output);
  assert.deepEqual(reread.worldTiles.tiles.getTile(0, 0), { blockId: 0 });
  assert.deepEqual(reread.worldTiles.tiles.getTile(0, 1), { blockId: 0, wireRed: true });
  assert.deepEqual(reread.worldTiles.tiles.getTile(0, 2), { blockId: 0 });
  reread.header.unrecognizedField = 1;
  assert.throws(() => writeWld(reread), /unsupported WLD edit/i);
  const malformed = Buffer.from(bytes);
  malformed.writeInt16LE(height, format.length + header.length + 2);
  await assert.rejects(readWld(malformed), /tile run length/i);
});

test("WLD layer edits preserve encodable flags on an absent block or wall", async () => {
  // Water over a wall with a foreground slope stored even though the cell has no block.
  const raw = await readWld(fixtureWorld({ waterCell: Buffer.from([13, 32, 1, 96]) }));
  const { tiles } = raw.worldTiles;
  const index = tiles.index(0, 1);
  assert.equal(tiles.getSlope(index), 2);
  tiles.wallId[index] = 215;
  const edited = (await readWld(writeWld(raw))).worldTiles.tiles;
  assert.equal(edited.getSlope(index), 2);
  assert.deepEqual(edited.getTile(0, 1), { wallId: 215, liquidType: 1, liquidAmount: 96 });

  // Water without a wall, with an invisible wall coating flag in the saved record.
  const coated = await readWld(fixtureWorld({ waterCell: Buffer.from([9, 1, 1, 4, 96]) }));
  const coatedTiles = coated.worldTiles.tiles;
  assert.equal(coatedTiles.flags[index], TileFlag.INVISIBLE_WALL);
  coatedTiles.liquidAmount[index] = 128;
  const editedCoating = (await readWld(writeWld(coated))).worldTiles.tiles;
  assert.equal(editedCoating.flags[index], TileFlag.INVISIBLE_WALL);
  assert.deepEqual(editedCoating.getTile(0, 1), { liquidType: 1, liquidAmount: 128 });
});

for (const fixture of ["lake", "mod", "titan"]) {
  test(`round-trips the ${fixture} world pair and targeted edits`, { skip: !fixtureDirectory }, async () => {
    const path = join(fixtureDirectory, fixture);
    const [wld, twld] = await Promise.all(["wld", "twld"].map((extension) => readFile(join(path, `world.${extension}`))));
    const raw = await readWld(wld);
    const sidecar = readTwld(twld);
    assert.ok(asBuffer(writeWld(raw)).equals(wld));
    assert.ok(asBuffer(writeTwld(sidecar)).equals(twld));

    const tiles = raw.worldTiles.tiles;
    const neighbor = tiles.getTile(0, 1);
    const firstTile = tiles.getTile(0, 0);
    tiles.setTile(0, 0, { ...firstTile, wireRed: !firstTile.wireRed, wallId: 513 });
    assert.throws(() => tiles.setTile(-1, 0, {}), /coordinates/i);
    assert.throws(() => tiles.setTile(0, 0, { blockId: 65536 }), /blockId/);
    const expected = tiles.getTile(0, 0);
    raw.header.spawnTileX++;
    if (raw.chests.chests.length) raw.chests.chests[0].name = "Codec test chest";
    if (fixture === "mod") sidecar.modData.find((entry) => entry.name === "Watch").data.progress++;
    const editedWld = writeWld(raw);
    const editedTwld = writeTwld(sidecar);
    const reopened = await readWld(editedWld);
    assert.deepEqual(reopened.worldTiles.tiles.getTile(0, 0), expected);
    assert.deepEqual(reopened.worldTiles.tiles.getTile(0, 1), neighbor);
    assert.equal(reopened.header.spawnTileX, raw.header.spawnTileX);
    assert.equal(reopened.chests.chests[0]?.name, raw.chests.chests[0]?.name);
    assert.deepEqual(readTwld(editedTwld), sidecar);
    assert.deepEqual(writeWld(reopened), editedWld);
  });
}

test("JS adds, edits and removes vanilla furniture records", async () => {
  const world = await readWld(fixtureWorld({ chestSlots: 40 }));
  const records = w => [w.chests.chests, w.signs.signs, w.tileEntities.entities];
  const [chests, signs, entities] = records(world);
  const original = structuredClone(records(world));
  const slots = count => Array(count).fill(null);
  const item = { id: 0, stack: 0, prefix: 0 };
  chests.push({ position: { x: 50, y: 50 }, items: slots(40) });
  signs.push({ position: { x: 54, y: 50 }, text: "Castle" });
  const states = [
    { npc: -1 }, { item }, { logicCheck: 1, on: false },
    { items: slots(9), dyes: slots(9) }, { item },
    { items: slots(2), dyes: slots(2) }, { item }, {},
  ];
  states.forEach((state, type) => entities.push({
    type, id: 20 + type, position: { x: 60 + type * 5, y: 50 }, ...state,
  }));
  const roundTrip = async () => records(await readWld(writeWld(world)));
  assert.deepEqual(await roundTrip(), records(world));
  chests.at(-1).items[39] = { id: 8, stack: 10, prefix: 0 };
  signs.at(-1).text = "Great Hall";
  entities.at(-4).item = { id: 4, stack: 1, prefix: 0 };
  entities.at(-2).item = { id: 1787, stack: 1, prefix: 0 };
  assert.deepEqual(await roundTrip(), records(world));
  chests.pop();
  signs.pop();
  entities.splice(-8);
  assert.deepEqual(await roundTrip(), original);
});
