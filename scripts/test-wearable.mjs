import test from "node:test";
import assert from "node:assert/strict";
import {
  copyFileSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  realpathSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { encodePng, decodePng } from "../.pi/lib/art-png.ts";
import { newImage } from "../.pi/lib/static-art.ts";
import { wearableActions } from "../tools/art-card/render.ts";
import register from "../.pi/extensions/preview-2d-asset.ts";

let tool;
register({
  registerTool(t) {
    tool = t;
  },
});
const render = (cwd, source, frame) =>
  tool.execute("wear", { type: "wearable", source, frame }, undefined, undefined, {
    cwd,
    sessionManager: {
      getEntries: () => [
        {
          type: "custom",
          customType: "mod",
          data: { modPath: "your_mods/Test" },
        },
      ],
    },
  });

test("try-on uses body layer order, hides covered pixels, and mirrors the equipped result", async () => {
  const { tryOn } = await import("../tools/player/try-on.mjs");
  const dot = (w, h, x, y, color) => {
    const im = newImage(w, h);
    im.rgba.writeUInt32BE(color, (y * w + x) * 4);
    return im;
  };
  const base = dot(40, 56, 16, 20, 0xffffffff);
  const read = async (name) =>
    name === "Player_0_0" ? base : newImage(360, 224);
  const back = dot(40, 56, 16, 20, 0xff0000ff);
  back.rgba.writeUInt32BE(0x00ff00ff, (20 * 40 + 3) * 4);
  const head = dot(40, 56, 16, 20, 0x0000ffff);
  const { bare, frames } = await tryOn({ head, back }, read);
  const pixel = (im, x, y) => im.rgba.readUInt32BE((im.width * y + x) * 4);
  const [right, left] = frames[0];
  const x = (bare.width - 40) / 2,
    y = (bare.height - 56) / 2;
  assert.notEqual(pixel(bare, x + 16, y + 20), 0);
  assert.equal(pixel(right, x + 16, y + 20), 0x0000ffff);
  assert.equal(pixel(right, x + 3, y + 20), 0x00ff00ff);
  assert.equal(pixel(left, left.width - 1 - x - 3, y + 20), 0x00ff00ff);
  const wings = newImage(86, 248);
  for (let i = 0; i < 4; i++)
    wings.rgba.writeUInt32BE(0xffff00ff, 4 * ((i * 62 + 28) * 86 + 20 + i));
  const wingViews = await tryOn({ wings }, read);
  assert.equal(wingViews.frames.length, 4);
  assert.equal(
    new Set(wingViews.frames.map(([img]) => img.rgba.toString("base64"))).size,
    4,
  );
});

test("equipment context shows separate standing parts and then the same pose on the player at independent zoom levels", async () => {
  const { tryOn, inspectionImages } =
    await import("../tools/player/try-on.mjs");
  const blank = newImage(360, 224);
  const body = newImage(360, 224),
    wings = newImage(86, 248);
  const mark = (image, x, y, color) =>
    image.rgba.writeUInt32BE(color, 4 * (image.width * y + x));
  mark(body, 15, 23, 0x113355ff);
  mark(body, 16, 56 + 22, 0x223344ff);
  mark(body, 80 + 17, 21, 0x557711ff);
  mark(wings, 30, 124 + 22, 0xaabbccff);
  const parts = { body, wings };
  const pose = await tryOn(parts, () => blank);
  const images = await inspectionImages(parts, pose);
  const separate = decodePng(images.equipment);
  const pair = decodePng(images.comparison);
  assert.deepEqual([separate.width, separate.height], [(40 + 86) * 5, 62 * 5]);
  assert.deepEqual([pair.width, pair.height], [848, 296]);
  const pixel = (x, y) =>
    separate.rgba.readUInt32BE(4 * (y * 5 * separate.width + x * 5));
  assert.equal(pixel(15, 23 + 3), 0x113355ff);
  assert.equal(pixel(16, 22 + 3), 0x223344ff);
  assert.equal(pixel(17, 21 + 3), 0x557711ff);
  assert.equal(pixel(40 + 30, 22), 0xaabbccff);
  for (const [j, expected] of [pose.bare, pose.frames[2][0]].entries()) {
    for (let y = 0; y < pair.height; y++)
      for (let x = 0; x < pair.width / 2; x++) {
        const actual = pair.rgba.readUInt32BE(
          4 * (y * pair.width + x + (j * pair.width) / 2),
        );
        assert.equal(
          actual,
          expected.rgba.readUInt32BE(
            4 * ((y >> 2) * expected.width + (x >> 2)),
          ),
        );
      }
  }
});

test("hair remains visible at both ends of the walk cycle", async () => {
  const { tryOn } = await import("../tools/player/try-on.mjs");
  const hair = newImage(40, 784);
  const blank = newImage(40, 1120);
  for (const row of [0, 13])
    hair.rgba.writeUInt32BE(0xffffffff, (row * 56 + 12) * 40 * 4);
  for (const pose of [6, 19]) {
    const { bare } = await tryOn(
      {},
      (name) => (name === "Player_Hair_1" ? hair : blank),
      pose,
    );
    assert.equal(bare.rgba[(20 * bare.width + 20) * 4 + 3], 255);
  }
});

test("walking and item poses use the matching head, arm, back and leg cells", async () => {
  const { tryOn } = await import("../tools/player/try-on.mjs");
  const blank = newImage(40, 1120);
  const head = newImage(40, 1120),
    legs = newImage(40, 1120);
  const back = newImage(40, 1120),
    body = newImage(360, 224);
  function mark(im, col, row, x, color) {
    im.rgba.writeUInt32BE(
      color,
      ((row * 56 + 20) * im.width + col * 40 + x) * 4,
    );
  }
  mark(head, 0, 7, 1, 0xff0000ff);
  mark(back, 0, 7, 2, 0x00ff00ff);
  mark(body, 4, 1, 3, 0x0000ffff);
  mark(legs, 0, 7, 4, 0xffff00ff);
  mark(legs, 0, 0, 4, 0xff00ffff);
  const render = async (i) =>
    (await tryOn({ head, body, legs, back }, () => blank, i)).frames[0][0];
  const pixel = (im, x, y) =>
    im.rgba.readUInt32BE(((8 + y) * im.width + 20 + x) * 4);
  const walk = await render(7);
  assert.equal(pixel(walk, 1, 20), 0xff0000ff);
  assert.equal(pixel(walk, 2, 20), 0x00ff00ff);
  assert.equal(pixel(walk, 3, 18), 0x0000ffff);
  assert.equal(pixel(walk, 4, 20), 0xffff00ff);
  assert.equal(pixel(await render(3), 4, 20), 0xff00ffff);
});

test("card and APNG sequences use player poses and keep optional layers separate", () => {
  const phases = (...slots) => {
    const worn = slots.map(slot => ({ slot, png: encodePng(newImage(40, 224)) }));
    return Object.fromEntries(wearableActions(worn).map(a => [a.label, a.frames]));
  };
  const base = phases("Body");
  assert.deepEqual(base.Idle, [0]);
  assert.deepEqual(base.Walk, [7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19]);
  assert.deepEqual(base.Swing, [1, 2, 3]);
  assert.deepEqual(base.Jump, [5]);
  assert.equal(base.Balloon, undefined);
  assert.deepEqual(phases("Balloon").Balloon, [20, 21, 22, 23]);
  const both = phases("Wings", "Balloon");
  assert.deepEqual(both.Wings, [20, 21, 22, 23]);
  assert.deepEqual(both.Balloon, [24, 25, 26, 27]);
});

test("selected poses inspect matching arm, leg, hair and layer frames even when armor hides a shirt", async () => {
  const { tryOn, inspectionImages } = await import("../tools/player/try-on.mjs");
  const parts = {
    body: newImage(360, 224),
    legs: newImage(40, 1120),
    shield: newImage(40, 1120),
    hair: newImage(40, 784),
    wings: newImage(80, 224),
    Player_0_13: newImage(360, 224),
  };
  function mark(image, col, row, x, color) {
    image.rgba.writeUInt32BE(color, ((row * 56 + 22) * image.width + col * 40 + x) * 4);
  }
  mark(parts.body, 4, 0, 8, 0x113355ff);
  mark(parts.legs, 0, 0, 9, 0x226688ff);
  mark(parts.shield, 0, 2, 10, 0x332299ff);
  mark(parts.hair, 0, 13, 11, 0x229977ff);
  mark(parts.wings, 0, 3, 12, 0x773344ff);
  mark(parts.Player_0_13, 4, 0, 13, 0x994488ff);
  const blank = newImage(360, 224);
  const inspect = async (pose) => {
    const view = await tryOn(parts, () => blank, pose);
    const { equipment, comparison } = await inspectionImages(parts, view);
    return [decodePng(equipment), decodePng(comparison)].map(
      im => hex => im.rgba.includes(Buffer.from(hex, "hex")),
    );
  };
  const [layers, pair] = await inspect(2);
  for (const color of ["113355ff", "226688ff", "332299ff"]) {
    assert.ok(layers(color), color);
    assert.ok(pair(color), color);
  }
  assert.ok(layers("994488ff"));
  assert.ok(!pair("994488ff"));
  const [walk, comparison] = await inspect(19);
  assert.ok(walk("229977ff"));
  assert.ok(walk("773344ff") && comparison("773344ff"));
  assert.ok(!walk("113355ff"));
});

function project(t) {
  const cwd = realpathSync(mkdtempSync(join(tmpdir(), "wearable test ")));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  for (const dir of ["tools", ".pi", "docs"])
    symlinkSync(join(process.cwd(), dir), join(cwd, dir), "junction");
  copyFileSync(".gamer-agent.local.json", join(cwd, ".gamer-agent.local.json"));
  const dir = "your_mods/Test/.preview";
  mkdirSync(join(cwd, dir), { recursive: true });
  return { cwd, dir };
}

test(
  "wearable frame is a player pose and saves no files",
  { skip: process.env.TERRARIA_ASSET_LIVE !== "1" },
  async (t) => {
    const { cwd, dir } = project(t);
    const source = { body: dir + "/body.png", shield: dir + "/shield.png" };
    const body = newImage(360, 224);
    body.rgba.writeUInt32BE(0x895523ff, ((20 * 360) + 4 * 40 + 13) * 4);
    writeFileSync(join(cwd, source.body), encodePng(body));
    writeFileSync(join(cwd, source.shield), encodePng(newImage(40, 1120)));
    const files = () => readdirSync(join(cwd, dir)).sort();
    const before = files();
    for (const frame of [0, 2, 4, 5, 6, 14, 19]) {
      const { content, details } = await render(cwd, source, frame);
      assert.equal(details.frame, frame);
      assert.equal(details.card, undefined);
      assert.equal(details.character, undefined);
      assert.equal(details.animationPreview, undefined);
      assert.equal(content.filter(c => c.type === "image").length, 2);
      for (const i of [0, 2]) assert.match(content[i].text, new RegExp("pose " + frame, "i"));
      for (const i of [1, 3]) {
        const image = decodePng(Buffer.from(content[i].data, "base64"));
        assert.equal(image.rgba.includes(Buffer.from("895523ff", "hex")), frame === 2);
      }
      assert.ok(!content.some(c => c.type === "text" && (!c.text.trim() || c.text.includes("]("))));
    }
    await assert.rejects(render(cwd, source, 20), /INVALID_FRAME/);
    assert.deepEqual(files(), before);
  },
);

test(
  "wearable preview links the input PNGs, returns two ordered images and retains earlier cards",
  { skip: process.env.TERRARIA_ASSET_LIVE !== "1" },
  async (t) => {
    const { cwd, dir } = project(t);
    const source = {};
    for (const [slot, w, h] of [
      ["head", 40, 1118],
      ["body", 360, 224],
      ["legs", 40, 1120],
      ["back", 40, 1120],
      ["wings", 86, 248],
    ]) {
      const image = newImage(w, h);
      image.rgba.writeUInt32BE(0x883377ff, 4 * (16 * w + 14));
      if (slot === "legs") {
        for (const offset of [1, w, w + 1])
          image.rgba.writeUInt32BE(0x883377ff, 4 * (16 * w + 14 + offset));
      }
      source[slot] = dir + "/" + slot + " v1.png";
      writeFileSync(join(cwd, source[slot]), encodePng(image));
    }
    const first = await render(cwd, { head: source.head });
    assert.match(first.content[0].text, /WARN\nOffline character preview\./);
    assert.match(first.content[0].text, /Image 1.*7×.*head v1.png.*40 × 56/s);
    assert.deepEqual(
      first.content.map((c) => c.type),
      ["text", "image", "text", "image", "text"],
    );
    assert.deepEqual(
      first.content
        .filter((c) => c.type === "image")
        .map((c) => {
          const image = decodePng(Buffer.from(c.data, "base64"));
          return [image.width, image.height];
        }),
      [
        [280, 392],
        [640, 288],
      ],
    );
    assert.match(first.content[2].text, /Image 2.*4×.*left.*right/is);
    assert.match(first.content.at(-1).text, /\[Finished PNG\].*head%20v1.png/);
    assert.match(
      first.content.at(-1).text,
      /\[Equipped character PNG\].*head%20v1.equipped.png/,
    );
    assert.equal(first.details.character, dir + "/head v1.equipped.png");
    assert.equal(first.details.animationPreview, dir + "/head v1.preview.apng");
    assert.match(first.content.at(-1).text, /\[Animation preview\].*head%20v1\.preview\.apng/);
    const loop = readFileSync(join(cwd, first.details.animationPreview));
    assert.equal(loop.readUInt32BE(loop.indexOf("acTL") + 4), 1 + 13 + 3 + 1);
    const sideBySide = decodePng(loop);
    assert.deepEqual([sideBySide.width, sideBySide.height], [2 * 80 * 4 + 12, 72 * 4]);
    const saved = readFileSync(join(cwd, first.details.character));
    const single = decodePng(saved);
    assert.deepEqual([single.width, single.height], [320, 288]);
    assert.ok(single.rgba[3] === 0);
    const pair = decodePng(Buffer.from(first.content[3].data, "base64"));
    for (let y = 0; y < single.height; y++)
      assert.deepEqual(
        single.rgba.subarray(y * 1280, (y + 1) * 1280),
        pair.rgba.subarray(y * 2560 + 1280, (y + 1) * 2560),
      );
    const html = readFileSync(join(cwd, first.details.card), "utf8");
    const all = await render(cwd, source);
    assert.deepEqual(
      all.content.map((c) => c.type),
      ["text", "image", "text", "image", "text"],
    );
    assert.match(
      all.content[0].text,
      /Head:.*Body:.*Legs:.*Back:.*Wings:.*86 × 62/s,
    );
    assert.equal(
      decodePng(Buffer.from(all.content[1].data, "base64")).width,
      1230,
    );
    const strip = decodePng(Buffer.from(all.content[3].data, "base64"));
    assert.ok(strip.width > strip.height * 2);
    assert.notEqual(all.details.card, first.details.card);
    assert.notEqual(all.details.animationPreview, first.details.animationPreview);
    assert.deepEqual(readFileSync(join(cwd, first.details.animationPreview)), loop);
    assert.notEqual(all.details.character, first.details.character);
    assert.deepEqual(readFileSync(join(cwd, first.details.character)), saved);
    assert.equal(readFileSync(join(cwd, first.details.card), "utf8"), html);
    const card = readFileSync(join(cwd, all.details.card), "utf8");
    assert.doesNotMatch(card, /download=/);
    assert.equal((card.match(/<details>/g) || []).length, 5);
    assert.doesNotMatch(card, /<script/i);
    assert.match(card, /@keyframes wear-walk/);
    assert.match(card, /@keyframes wear-swing/);
    assert.match(card, /--index:0">0<\/span>/);
    assert.match(card, /--index:19">19<\/span>/);
    assert.match(card, /--index:20">W0<\/span>/);
    assert.match(card, /name="pose" value="19"/);
    assert.match(card, /name="pose" value="23"/);
    assert.match(card, /data-slot="Body"/);
    assert.equal((card.match(/name="part"/g) || []).length, 5);
    assert.doesNotMatch(html, /name="part"/);
    assert.doesNotMatch(html, /name="pose" value="20"/);
    assert.match(card, /86 × 248/);
    assert.match(all.content.at(-1).text, /\[Wings PNG\]/);
    assert.match(all.content.at(-1).text, /\[Body PNG\]/);
    assert.match(all.content.at(-1).text, /WARN: .*head v1\.png.*pixelate/s);
    assert.match(all.content.at(-1).text, /WARN: .*wings v1\.png/);
    assert.doesNotMatch(all.content.at(-1).text, /WARN: .*legs v1\.png/);
    const balloon = dir + "/balloon.png";
    const hair = dir + "/hair.png";
    writeFileSync(join(cwd, balloon), encodePng(newImage(52, 224)));
    writeFileSync(join(cwd, hair), encodePng(newImage(42, 784)));
    const mixedSlots = await render(cwd, {
      ...source,
      balloon,
      hair,
      handsOn: source.body,
      player: { Player_0_6: source.body },
    });
    const mixedCard = readFileSync(join(cwd, mixedSlots.details.card), "utf8");
    assert.match(mixedCard, /@keyframes wear-balloon/);
    assert.match(mixedCard, /name="pose" value="27"/);
    assert.match(mixedCard, /--index:27">B3<\/span>/);
    const mixedLoop = readFileSync(join(cwd, mixedSlots.details.animationPreview));
    assert.equal(mixedLoop.readUInt32BE(mixedLoop.indexOf("acTL") + 4), 18 + 4 + 4);
    assert.match(mixedCard, /--HandsOn0:translate\(200%,0%\)/);
    assert.match(mixedCard, /data-slot="Player_0_6"/);
    assert.match(
      mixedSlots.content[0].text,
      /Balloon:.*52 × 56.*Hair:.*42 × 56/s,
    );
    assert.doesNotMatch(mixedSlots.content[2].text, /undefined/);
    const fixed = await render(cwd, { balloon: source.legs });
    assert.doesNotMatch(
      readFileSync(join(cwd, fixed.details.card), "utf8"),
      /@keyframes wear-balloon/,
    );
    await assert.rejects(
      render(cwd, { player: { Player_0_6: "your_mods/Other/shirt.png" } }),
    );
    const cache = ".preview/terraria-assets-v1";
    mkdirSync(join(cwd, cache), { recursive: true });
    const back = cache + "/Acc_Back_9_HivePack_0d67e42f.png";
    copyFileSync(join(cwd, source.back), join(cwd, back));
    const original = await render(cwd, { back });
    assert.equal(original.details.path, back);
    assert.match(original.content[0].text, /Reference artwork/);
    assert.doesNotMatch(original.content[0].text, /Adjust the artwork/);
    const mixed = await render(cwd, { back, head: source.head });
    assert.match(
      mixed.content[0].text,
      /Head: .*your artwork.*Back: .*reference/is,
    );
    const wings = await render(cwd, { wings: source.wings });
    assert.match(wings.content[0].text, /Layer frame 2.*86 × 62/s);
    assert.ok(original.details.card.startsWith(dir + "/"));
    assert.doesNotMatch(original.content[0].text, /OUTPUT_CONFLICT/);
    await assert.rejects(render(cwd, { back: cache + "/arbitrary.png" }));
    await assert.rejects(render(cwd, { head: "your_mods/Other/hat.png" }));
    await assert.rejects(render(cwd, {}));
    await assert.rejects(render(cwd, source.head));
  },
);

test("wearable draws accessories, composite gloves and offhand balloon frames", async () => {
  const { tryOn } = await import("../tools/player/try-on.mjs");
  const blank = newImage(40, 1120);
  for (const slot of [
    "front",
    "shoes",
    "waist",
    "shield",
    "neck",
    "face",
    "beard",
    "handsOn",
    "handsOff",
    "balloon",
  ]) {
    const gloves = slot.startsWith("hands");
    const balloon = slot === "balloon";
    const sheet = newImage(
      gloves ? 360 : balloon ? 52 : 40,
      gloves || balloon ? 224 : 1120,
    );
    const mark = (x, y) =>
      sheet.rgba.writeUInt32BE(0xdeadbeff, (y * sheet.width + x) * 4);
    if (gloves) mark(96, slot === "handsOn" ? 20 : 132);
    else if (balloon) for (let i = 0; i < 4; i++) mark(24 + i, i * 56 + 5);
    else mark(16, 20);
    const { bare, frames } = await tryOn({ [slot]: sheet }, () => blank);
    assert.ok(frames[0][0].rgba.includes(Buffer.from("deadbeff", "hex")), slot);
    assert.equal(bare.rgba.some(Boolean), false);
    if (balloon)
      assert.equal(
        new Set(frames.map(([f]) => f.rgba.toString("hex"))).size,
        4,
      );
  }
});

test("wearable replaces resolved body textures and uses the selected hair and tint", async () => {
  const { tryOn } = await import("../tools/player/try-on.mjs");
  const blank = newImage(40, 1120);
  const hair = newImage(40, 784),
    shirt = newImage(360, 224);
  hair.rgba.writeUInt32BE(0xffffffff, 4 * (40 * 12 + 20));
  shirt.rgba.writeUInt32BE(0xffffffff, 4 * (360 * 28 + 18));
  for (const mode of ["full", "hat", "hide"]) {
    const { bare, frames } = await tryOn(
      {
        head: blank,
        [mode === "full" ? "hair" : "hairAlt"]: hair,
        Player_0_6: shirt,
      },
      (name) => (name === "Player_Hair_65" ? hair : blank),
      0,
      {
        hairStyle: 65,
        hairMode: mode,
        hairColor: "#abc123",
        shirtColor: "#123456",
      },
    );
    const has = (f, hex) => f.rgba.includes(Buffer.from(hex, "hex"));
    assert.ok(has(bare, "abc123ff"));
    assert.equal(has(frames[0][0], "abc123ff"), mode !== "hide");
    assert.ok(has(frames[0][0], "123456ff"));
    assert.ok(!has(bare, "123456ff"));
  }
});

test("a covered player shirt remains visible in the separate parts image", async () => {
  const { tryOn, inspectionImages } =
    await import("../tools/player/try-on.mjs");
  const shirt = newImage(360, 224);
  shirt.rgba.writeUInt32BE(0xfc2345ff, (360 * 20 + 14) * 4);
  const parts = { Player_0_6: shirt, body: newImage(360, 224) };
  const view = await tryOn(parts, () => newImage(360, 224));
  const { equipment, comparison } = await inspectionImages(parts, view);
  const color = Buffer.from("fc2345ff", "hex");
  assert.ok(decodePng(equipment).rgba.includes(color));
  assert.ok(!decodePng(comparison).rgba.includes(color));
});

test("the back half of a front accessory goes behind the arm", async () => {
  const { tryOn } = await import("../tools/player/try-on.mjs");
  const front = newImage(40, 1120),
    handsOn = newImage(360, 224);
  for (const x of [12, 25]) {
    front.rgba.writeUInt32BE(0xff0000ff, (40 * 20 + x) * 4);
    handsOn.rgba.writeUInt32BE(0x0000ffff, (360 * 20 + 80 + x) * 4);
  }
  const { frames } = await tryOn({ front, handsOn }, () => newImage(360, 224));
  const sample = (x) => frames[0][0].rgba.readUInt32BE((80 * 28 + 20 + x) * 4);
  assert.equal(sample(12), 0xff0000ff);
  assert.equal(sample(25), 0x0000ffff);
});
