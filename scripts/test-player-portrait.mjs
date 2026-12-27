import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { decodePng } from "../.pi/lib/art-png.ts";
import { portrait } from "../tools/player/portrait.mjs";

const runtime = {
  skip: !process.env.PI_DESKTOP_DOTNET && "Pi Desktop runtime is required",
};
const summary = {
  skinVariant: 0,
  hair: 0,
  skinColor: "#FF9060",
  eyeColor: "#604020",
  hairColor: "#204080",
  shirtColor: "#00CC00",
  underShirtColor: "#30AC50",
  pantsColor: "#606080",
  shoeColor: "#654030",
};

function xnb(width, height, marks) {
  const reader = Buffer.from("Microsoft.Xna.Framework.Content.Texture2DReader");
  const rgba = Buffer.alloc(width * height * 4);
  for (const [x, y, pixel] of marks) {
    rgba.set(pixel, (y * width + x) * 4);
  }
  const geometry = Buffer.alloc(20);
  [0, width, height, 1, rgba.length].forEach((value, i) => {
    geometry.writeInt32LE(value, 4 * i);
  });
  const header = Buffer.from([0x58, 0x4e, 0x42, 0x77, 5, 0, 0, 0, 0, 0]);
  const body = Buffer.concat([
    Buffer.from([1, reader.length]),
    reader,
    Buffer.from([0, 0, 0, 0, 0, 1]),
    geometry,
    rgba,
  ]);
  header.writeInt32LE(header.length + body.length, 6);
  return Buffer.concat([header, body]);
}

function contentFixture(t) {
  const contentDir = mkdtempSync(join(tmpdir(), "tml portrait "));
  t.after(() => rmSync(contentDir, { recursive: true, force: true }));
  const images = join(contentDir, "Images");
  mkdirSync(join(images, "Armor"), { recursive: true });
  const texture = (name, width, height, marks = []) =>
    writeFileSync(join(images, name + ".xnb"), xnb(width, height, marks));
  for (const part of [0, 1, 2, 10, 11, 12, 15]) {
    texture("Player_0_" + part, 40, 168);
  }
  for (const part of [3, 4, 5, 6, 7, 8, 9, 13]) {
    texture("Player_0_" + part, 120, 224);
  }
  texture("Player_Hair_1", 40, 56, [[19, 20, [255, 255, 255, 255]]]);
  texture("Player_HairAlt_1", 40, 56);
  texture("Armor_Head_11", 40, 56, [[19, 20, [200, 0, 0, 255]]]);
  texture("Armor_Head_1", 40, 56, [[19, 20, [0, 0, 200, 255]]]);
  texture("Armor_Head_14", 40, 56, [[19, 0, [128, 32, 128, 255]]]);
  texture("Armor/Armor_1", 120, 224, [[18, 28, [48, 96, 144, 255]]]);
  texture("Armor_Legs_1", 40, 56, [[18, 40, [0, 200, 0, 255]]]);
  return { contentDir };
}

test("portrait combines loader armor with base body textures", runtime, async (t) => {
  const options = contentFixture(t);
  const overlay = join(options.contentDir, "loader");
  mkdirSync(join(overlay, "Images"), { recursive: true });
  writeFileSync(join(overlay, "Images", "Armor_Head_1.xnb"), xnb(40, 56, [[19, 20, [9, 99, 199, 255]]]));
  const input = { ...summary, armor: [{ slot: 0, id: 89 }] };
  const base = await portrait(input, options);
  const result = await portrait(input, { ...options, contentDirs: [overlay, options.contentDir] });
  assert.deepEqual(result.base, base.base);
  assert.ok(pixels(decodePng(result.equipped)).some(([, , color]) => color[1] === 99));
});

function pixels(image) {
  const visible = [];
  for (let i = 0; i < image.rgba.length; i += 4) {
    if (!image.rgba[i + 3]) continue;
    const x = (i / 4) % image.width;
    const y = Math.floor(i / 4 / image.width);
    visible.push([x, y, [...image.rgba.subarray(i, i + 4)]]);
  }
  return visible;
}

test(
  "portrait returns transparent native-size PNGs and applies vanity over armor",
  runtime,
  async (t) => {
    const options = contentFixture(t);
    const functional = { slot: 0, id: 88, stack: 1 };
    const vanity = { slot: 10, id: 89, stack: 1 };
    const bare = await portrait(summary, options);
    const armored = await portrait(
      { ...summary, armor: [functional] },
      options,
    );
    const dressed = await portrait(
      { ...summary, armor: [functional, vanity] },
      options,
    );
    const restored = await portrait(
      { ...summary, armor: [functional] },
      options,
    );

    assert.deepEqual(bare.base, bare.equipped);
    assert.deepEqual(dressed.base, bare.base);
    assert.deepEqual(restored.equipped, armored.equipped);
    for (const [bytes, expected] of [
      [bare.base, [32, 64, 128, 255]],
      [armored.equipped, [200, 0, 0, 255]],
      [dressed.equipped, [0, 0, 200, 255]],
    ]) {
      assert.ok(Buffer.isBuffer(bytes));
      const image = decodePng(bytes);
      assert.deepEqual([image.width, image.height], [59, 66]);
      assert.deepEqual(pixels(image), [[28, 26, expected]]);
    }
    assert.deepEqual(dressed.warnings, []);
  },
);

test(
  "portrait reads nested composite chest textures alongside leg armor",
  runtime,
  async (t) => {
    const result = await portrait(
      {
        ...summary,
        armor: [
          { slot: 1, id: 80, stack: 1 },
          { slot: 2, id: 76, stack: 1 },
        ],
      },
      contentFixture(t),
    );
    assert.deepEqual(pixels(decodePng(result.equipped)), [
      [28, 26, [32, 64, 128, 255]],
      [27, 34, [48, 96, 144, 255]],
      [27, 46, [0, 200, 0, 255]],
    ]);
    assert.deepEqual(result.warnings, []);
  },
);

test(
  "portrait preserves tall gear pixels above the native panel",
  runtime,
  async (t) => {
    const result = await portrait(
      { ...summary, armor: [{ slot: 10, id: 238, stack: 1 }] },
      contentFixture(t),
    );
    assert.deepEqual(pixels(decodePng(result.equipped)), [
      [28, 6, [128, 32, 128, 255]],
    ]);
    assert.deepEqual(result.warnings, []);
  },
);

test(
  "portrait reports missing equipment artwork and keeps the base appearance",
  runtime,
  async (t) => {
    const options = contentFixture(t);
    const result = await portrait(
      {
        ...summary,
        armor: [{ slot: 0, id: 90, stack: 1 }],
      },
      options,
    );
    assert.deepEqual(result.equipped, result.base);
    assert.ok(
      result.warnings.some((warning) => warning.includes("Armor_Head_2")),
    );
  },
);

test(
  "portrait keeps the equipped frame when a missing texture affects only the base",
  runtime,
  async (t) => {
    const options = contentFixture(t);
    rmSync(join(options.contentDir, "Images", "Player_Hair_1.xnb"));
    const result = await portrait({ ...summary, armor: [{ slot: 10, id: 89, stack: 1 }] }, options);
    assert.equal(result.base, undefined);
    assert.ok(result.equipped?.length);
    assert.ok(result.warnings.some((warning) => warning.includes("Player_Hair_1")));
  },
);

test(
  "portrait keeps the base frame when the equipped hair texture is corrupt",
  runtime,
  async (t) => {
    const options = contentFixture(t);
    writeFileSync(join(options.contentDir, "Images", "Player_HairAlt_1.xnb"), "not an XNB");
    const result = await portrait({ ...summary, armor: [{ slot: 10, id: 238, stack: 1 }] }, options);
    assert.ok(result.base?.length);
    assert.equal(result.equipped, undefined);
    assert.ok(result.warnings.some((warning) => warning.includes("Player_HairAlt_1")));
  },
);

test("portrait skips frames without any visible pixels", runtime, async (t) => {
  const options = contentFixture(t);
  writeFileSync(join(options.contentDir, "Images", "Player_Hair_1.xnb"), xnb(40, 56, []));
  const { base, equipped } = await portrait(summary, options);
  assert.equal(base, undefined);
  assert.equal(equipped, undefined);
});

test(
  "portrait warns about omitted accessories and dyes",
  runtime,
  async (t) => {
    const result = await portrait(
      {
        ...summary,
        armor: [{ slot: 13, id: 53, stack: 1 }],
        dye: [{ slot: 0, id: 1007, stack: 1 }],
      },
      contentFixture(t),
    );
    assert.deepEqual(result.equipped, result.base);
    assert.deepEqual(result.warnings, [
      "Accessories and vanity accessories are omitted from the portrait.",
      "Dyes are omitted from the portrait.",
    ]);
  },
);
