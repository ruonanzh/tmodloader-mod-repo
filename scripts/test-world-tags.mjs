import assert from "node:assert/strict";
import { test } from "node:test";
import { gzipSync, gunzipSync } from "node:zlib";
import * as nbt from "../tools/world/twld.mjs";

// Empty tML compound lists and an unrelated short with a noncanonical NaN.
const original = gzipSync(Buffer.from(
  "0a00000900066368657374730a0000000009000c74696c65456e7469746965730a00000000" +
  "0a00056f74686572020001780004050001797fa123450000", "hex",
));

test("tag appends mod items and entities with tML field widths and preserves unrelated bytes", () => {
  const { tag, readTwld, writeTwld } = nbt;
  const data = readTwld(original);
  const sword = tag({ slot: 38, mod: "Lab", name: "Sword", stack: 7, data: { level: 73 } }, { slot: "short" });
  data.chests.push(tag({ x: 159, y: 154, items: [sword] }));
  data.tileEntities.push(tag({
    mod: "Lab", name: "Altar", X: 164, Y: 154, data: { energy: 500, enabled: true },
  }, { X: "short", Y: "short" }));
  const written = writeTwld(data);
  const bytes = gunzipSync(written);
  assert.ok(bytes.includes(Buffer.from("020004736c6f740026", "hex")));
  assert.ok(bytes.includes(Buffer.from("0200015800a402000159009a", "hex")));
  assert.ok(bytes.includes(Buffer.from("030006656e65726779000001f4010007656e61626c656401", "hex")));
  const reopened = readTwld(written);
  assert.deepEqual(reopened, data);
  reopened.tileEntities[0].data.energy = 1000;
  assert.equal(readTwld(writeTwld(reopened)).tileEntities[0].data.energy, 1000);
  reopened.chests.pop();
  reopened.tileEntities.pop();
  assert.deepEqual(gunzipSync(writeTwld(reopened)), gunzipSync(original));
});

test("tag adds fields and typed lists to a decoded compound without losing its original types", () => {
  const { tag, readTwld, writeTwld } = nbt;
  const data = readTwld(original);
  const extra = data.other;
  extra.flags = [true, false];
  extra.history = [];
  extra.stats = tag({ damage: 0.7, prefix: 200, time: 17n, scale: 2 }, {
    damage: "float", prefix: "byte", scale: "double",
  });
  extra.items = [];
  extra.bytes = new Uint8Array([0, 255]);
  assert.equal(tag(extra, { history: ["short"] }), extra);
  extra.history.push(3);
  extra.items.push(tag({ name: "Ring" }));
  const written = writeTwld(data);
  const bytes = gunzipSync(written);
  assert.ok(bytes.includes(Buffer.from("020001780004050001797fa12345", "hex")));
  assert.ok(bytes.includes(Buffer.from("090007686973746f727902000000010003", "hex")));
  const reopened = readTwld(written);
  assert.deepEqual(reopened, data);
  assert.equal(reopened.other.stats.damage, Math.fround(0.7));
  assert.equal(reopened.other.stats.prefix & 255, 200);
  assert.deepEqual(reopened.other.flags, [1, 0]);
  delete reopened.other.history;
  assert.deepEqual(readTwld(writeTwld(reopened)), reopened);
});

test("tag rejects unknown type names and unrepresentable values", () => {
  const { tag, readTwld, writeTwld } = nbt;
  const data = readTwld(original);
  assert.throws(() => tag({ X: 1 }, { X: "shrot" }), /shrot/);
  assert.throws(() => tag({ X: null }), /NBT/);
  assert.throws(() => {
    data.chests.push(tag({ slot: 32768 }, { slot: "short" }));
    writeTwld(data);
  }, /Int16/i);
});

test("extending a compound preserves an untouched untyped empty list and accepts Node byte buffers", () => {
  const root = nbt.readTwld(gzipSync(Buffer.from("0a000009000161000000000000", "hex")));
  root.extra = Buffer.from([1, 2]);
  nbt.tag(root);
  const bytes = nbt.writeTwld(root);
  assert.ok(gunzipSync(bytes).includes(Buffer.from("090001610000000000", "hex")));
  assert.deepEqual(nbt.readTwld(bytes), root);
});
