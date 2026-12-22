import assert from "node:assert/strict";
import test from "node:test";
import { renderBody } from "../tools/player/body.mjs";

const summary = {
  skinVariant: 0,
  hair: 0,
  hairColor: "#804020",
  skinColor: "#FF8040",
  eyeColor: "#102040",
  shirtColor: "#8090A0",
  underShirtColor: "#A09080",
  pantsColor: "#112233",
  shoeColor: "#443322",
};

function textures(marked = {}, missing = []) {
  return async (name) => {
    if (missing.includes(name)) return null;
    const playerLayer = Number(name.split("_").at(-1));
    const composite = /^Player_\d+_/.test(name) && [3, 4, 5, 6, 7, 8, 9, 13].includes(playerLayer);
    const width = composite || name.startsWith("Armor/") ? 360 : 40;
    const height = composite || name.startsWith("Armor/") ? 224 : 168;
    const rgba = Buffer.alloc(width * height * 4);
    for (const [x, y, pixel] of marked[name] ?? []) {
      rgba.set(pixel, (y * width + x) * 4);
    }
    return { width, height, rgba };
  };
}

function pixel(image, x, y) {
  const offset = (y * image.width + x) * 4;
  return Array.from(image.rgba.subarray(offset, offset + 4));
}

test("renders the native standing canvas with inherited skin, coat color and front arm crop", async () => {
  const read = textures({
    Player_0_0: [[20, 12, [255, 128, 64, 255]]],
    Player_0_2: [[21, 12, [255, 255, 255, 255]]],
    Player_3_14: [[20, 40, [255, 255, 255, 255]]],
    Player_3_13: [[102, 37, [255, 255, 255, 255]]],
    Player_0_13: [[102, 37, [255, 255, 255, 255]]],
    Player_Hair_1: [[20, 8, [255, 255, 255, 255]]],
  });
  const result = await renderBody({ ...summary, skinVariant: 3 }, {}, read);
  assert.deepEqual([result.width, result.height], [59, 66]);
  assert.deepEqual(pixel(result, 29, 18), [255, 64, 16, 255]);
  assert.deepEqual(pixel(result, 30, 18), [16, 32, 64, 255]);
  assert.deepEqual(pixel(result, 29, 46), [128, 144, 160, 255]);
  assert.deepEqual(pixel(result, 31, 43), [128, 144, 160, 255]);
  assert.deepEqual(pixel(result, 29, 14), [128, 64, 32, 255]);
});

test("draws long hair behind the face and blends translucent hair over the face", async () => {
  const read = textures({
    Player_0_0: [[20, 12, [64, 128, 255, 255]], [20, 33, [64, 128, 255, 255]]],
    Player_Hair_7: [[20, 12, [200, 100, 50, 128]], [20, 33, [200, 100, 50, 128]]],
  });
  const result = await renderBody({ ...summary, hair: 6 }, {}, read);
  assert.deepEqual(pixel(result, 29, 18), [82, 44, 35, 255]);
  assert.deepEqual(pixel(result, 29, 39), [64, 64, 64, 255]);
});

test("uses the alternate hair under a hat, hides skin, and assembles female shoulders", async () => {
  const read = textures({
    Player_0_0: [[20, 12, [255, 255, 255, 255]]],
    Player_HairAlt_1: [[19, 9, [255, 255, 255, 255]], [20, 12, [255, 255, 255, 255]]],
    Armor_Head_7: [[20, 12, [150, 120, 180, 255]]],
    "Armor/Armor_1": [[20, 197, [255, 222, 123, 255]], [20, 29, [255, 255, 255, 255]]],
    Player_4_7: [[101, 37, [255, 255, 255, 255]]],
  });
  const result = await renderBody(
    { ...summary, skinVariant: 4 },
    {
      head: { slot: 7, texture: "Armor_Head_7" },
      body: { slot: 1, texture: "Armor/Armor_1", composite: true },
      features: { hairMode: "hat", hideHead: true, hideTopSkin: true, missingArm: true },
    },
    read,
  );
  assert.deepEqual(pixel(result, 28, 15), [128, 64, 32, 255]);
  assert.deepEqual(pixel(result, 29, 18), [150, 120, 180, 255]);
  assert.deepEqual(pixel(result, 29, 35), [255, 222, 123, 255]);
  assert.deepEqual(pixel(result, 25, 43), [0, 0, 0, 0]);
});

test("falls back to bare hair when a helmet texture is missing", async () => {
  const read = textures(
    { Player_Hair_1: [[20, 8, [255, 255, 255, 255]]] },
    ["Armor_Head_7"],
  );
  const result = await renderBody(summary, {
    head: { slot: 7, texture: "Armor_Head_7" },
    features: { hairMode: "hide", hideHead: true },
  }, read);
  assert.deepEqual(pixel(result, 29, 14), [128, 64, 32, 255]);
});


test("preserves hat pixels that extend above the native panel", async () => {
  const read = textures({
    Armor_Head_56: [[16, 0, [180, 120, 60, 255]]],
  });
  const result = await renderBody(summary, {
    head: { slot: 56, texture: "Armor_Head_56" },
    features: { hairMode: "hide", tallHat: true },
  }, read);
  assert.deepEqual(pixel(result, 25, 6), [180, 120, 60, 255]);
});
