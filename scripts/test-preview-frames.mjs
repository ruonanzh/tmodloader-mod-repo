import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { searchAssets } from "../.pi/lib/asset-search.ts";
import { decodePng } from "../.pi/lib/art-png.ts";
import register from "../.pi/extensions/find-game-asset.ts";

test("texture families respect underscore boundaries", () => {
  const rows = [
    "Player_Hair_11",
    "Player_HairAlt_11",
    "Item_11",
    "ItemFlame_11",
  ].map((name) => ({ key: "Images/" + name }));
  assert.deepEqual(
    searchAssets(rows, {}, "", "player_hair").map((r) => r.key),
    ["Images/Player_Hair_11"],
  );
  assert.deepEqual(
    searchAssets(rows, {}, "", "Item").map((r) => r.key),
    ["Images/Item_11"],
  );
});
test("the exported index selects visible frames and leaves special layouts intact", () => {
  const index = new Map(
    readFileSync("docs/game-data/asset-frames.tsv", "utf8")
      .trim()
      .split(/\r?\n/)
      .slice(1)
      .map((line) => {
        const [key, x, y, width, height] = line.split("\t");
        return [key, [x, y, width, height].map(Number)];
      }),
  );
  for (const [key, rect] of Object.entries({
    Player_Hair_87: [0, 0, 40, 56],
    Acc_Back_24: [0, 56, 40, 56],
    Item_75: [0, 0, 22, 24],
    NPC_3: [0, 0, 38, 48],
    Projectile_334: [0, 0, 62, 40],
    Projectile_836: [0, 0, 14, 20],
  }))
    assert.deepEqual(index.get("Images/" + key), rect, key);
  for (const k of [
    "NPC_668",
    "Projectile_632",
    "Projectile_957",
    "Player_Hair_16",
    "Armor/Armor_1",
    "Tiles_21",
  ])
    assert.ok(!index.has("Images/" + k), k);
});
test("known vertical layouts use tML counts and sampled frame sizes", async () => {
  const { readAssetFrames } = await import("../.pi/lib/asset-frames.ts");
  const index = readAssetFrames(process.cwd());
  for (const [key, frameCount, frameWidth, frameHeight, strideY] of [
    ["Item_75", 8, 22, 24, 26],
    ["NPC_32", 3, 40, 56, 56],
    ["TownNPCs/Guide_Default", 26, 40, 56, 56],
    ["TownNPCs/Shimmered/Guide_Default", 26, 40, 56, 56],
    ["TownNPCs/Angler_Default_Party", 23, 40, 58, 58],
    ["Projectile_602", 4, 18, 48, 50],
    ["Projectile_703", 8, 32, 54, 56],
  ]) {
    assert.deepEqual(
      index.get("Images/" + key)?.layout,
      { frameCount, frameWidth, frameHeight, strideY },
      key,
    );
  }
  for (const key of ["Acc_Back_24", "NPC_127", "Projectile_836"]) {
    const frame = index.get("Images/" + key);
    assert.ok(frame.rect, key);
    assert.equal(frame.layout, undefined, key);
  }
  assert.ok(!index.has("Images/TownNPCs/Portraits/Portrait_Guide"));
});

test("legacy rectangles and unambiguous extracted filenames remain usable", async (t) => {
  const { readAssetFrames, extractedKey } =
    await import("../.pi/lib/asset-frames.ts");
  const { mkdtempSync, mkdirSync, rmSync, writeFileSync } =
    await import("node:fs");
  const { join } = await import("node:path");
  const { tmpdir } = await import("node:os");
  const root = mkdtempSync(join(tmpdir(), "legacy-frames-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const dir = join(root, "docs/game-data"),
    cache = ".preview/terraria-assets-v1/";
  mkdirSync(dir, { recursive: true });
  writeFileSync(
    join(dir, "asset-frames.tsv"),
    [
      "key\tx\ty\twidth\theight",
      "Images/NPC_1\t0\t0\t32\t26",
      "Images/NPC_10\t0\t0\t32\t26",
      "Images/TownNPCs/Guide_Default\t0\t0\t40\t56",
      "Images/TownNPCs/Shimmered/Guide_Default\t0\t0\t40\t56",
    ].join("\r\n"),
  );
  const row = readAssetFrames(root).get("Images/NPC_10");
  assert.deepEqual(row.rect, [0, 0, 32, 26]);
  assert.equal(row.layout, undefined);
  assert.equal(
    extractedKey(root, cache + "NPC_10_Bunny_1a2b3c4d.png"),
    "Images/NPC_10",
  );
  assert.equal(
    extractedKey(root, join(root, cache, "Tiles_18_1a2b3c4d.png")),
    "Images/Tiles_18",
  );
  assert.equal(
    extractedKey(root, cache + "Guide_Default_TownNPC_1a2b3c4d.png"),
    undefined,
  );
  assert.equal(
    extractedKey(root, "your_mods/star/NPC_10_Bunny_1a2b3c4d.png"),
    undefined,
  );
  mkdirSync(join(root, cache), { recursive: true });
  const meta = join(root, cache, "NPC_10_Bunny_1a2b3c4d.json");
  writeFileSync(
    meta,
    JSON.stringify({ key: "Images/NPC_10", source: "12345" }),
  );
  assert.equal(
    extractedKey(root, cache + "NPC_10_Bunny_1a2b3c4d.png"),
    undefined,
  );
});

test(
  "info and extract expose known layouts without changing the PNG",
  {
    skip: process.env.TERRARIA_ASSET_LIVE !== "1",
  },
  async () => {
    let api;
    register({
      registerTool(tool) {
        api = tool;
      },
    });
    const cwd = process.cwd(),
      key = "Images/TownNPCs/Guide_Default";
    const call = (action, params = { key }) =>
      api.execute("test", { action, ...params }, undefined, undefined, { cwd });
    const info = await call("info"),
      extract = await call("extract");
    const { extractedKey } = await import("../.pi/lib/asset-frames.ts");
    for (const result of [info, extract]) {
      assert.deepEqual(result.details.item.layout, {
        frameCount: 26,
        frameWidth: 40,
        frameHeight: 56,
        strideY: 56,
      });
      assert.equal(extractedKey(cwd, result.details.item.png), key);
      assert.match(result.content[0].text, /"frameCount":26/);
      assert.equal(
        decodePng(readFileSync(result.details.item.png)).height,
        1456,
      );
    }
    assert.equal(info.details.item.png, extract.details.item.png);
    assert.equal(
      (await call("info", { key: "Images/Acc_Back_24" })).details.item.layout,
      undefined,
    );
    const preview = await call("preview", { keys: [key], singleFrame: true });
    assert.deepEqual(preview.details.items[0].previewRect, [0, 0, 40, 56]);
    assert.equal(preview.details.items[0].layout, undefined);
  },
);
test(
  "live comparison crops only on request, pages in order and preserves full PNGs",
  { skip: process.env.TERRARIA_ASSET_LIVE !== "1" },
  async () => {
    let api;
    register({
      registerTool(t) {
        api = t;
      },
    });
    const call = async (p) =>
      api.execute("test", p, undefined, undefined, { cwd: process.cwd() });
    const keys = ["Images/Player_Hair_87", "Images/Item_156"];
    const preview = (p) => call({ action: "preview", keys, ...p });
    const full = await preview({});
    assert.equal(
      (await preview({ singleFrame: false })).details.preview,
      full.details.preview,
    );
    const cropped = await preview({ singleFrame: true });
    assert.ok(cropped.details.scales[0] > full.details.scales[0]);
    assert.equal(cropped.details.scales[1], full.details.scales[1]);
    assert.equal(
      decodePng(readFileSync(cropped.details.items[0].png)).height,
      784,
    );
    const page = await call({
      action: "preview",
      type: "Player_Hair",
      singleFrame: true,
    });
    assert.ok(page.details.items.length >= 165);
    assert.equal(page.details.items[86].key, keys[0]);
    assert.ok(
      page.details.items.every((i) => i.key.startsWith("Images/Player_Hair_")),
    );
    assert.ok(page.content[0].text.length < 2500);
    let img = decodePng(Buffer.from(page.content[1].data, "base64"));
    assert.ok(Math.max(img.width, img.height) <= 1600);
    const next = await call({
      action: "preview",
      type: "Player_Hair",
      singleFrame: true,
      offset: page.details.nextOffset,
    });
    assert.equal(
      next.details.items[0].key,
      "Images/Player_Hair_" + (page.details.items.length + 1),
    );
    assert.equal(next.details.nextOffset, undefined);
    const reversed = page.details.items
      .concat(next.details.items)
      .slice(0, 200)
      .map((i) => i.key)
      .reverse();
    const lastPage = await preview({
      keys: reversed,
      offset: page.details.nextOffset,
      singleFrame: true,
    });
    assert.deepEqual(
      lastPage.details.items.map((i) => i.key),
      reversed.slice(page.details.nextOffset),
    );
    assert.equal(lastPage.details.nextOffset, undefined);
    const pastEnd = await preview({ offset: keys.length });
    assert.equal(pastEnd.details.status, "PASS");
    assert.equal(pastEnd.details.success, 0);
    assert.equal(pastEnd.content.length, 1);
    const batch = await call({
      action: "batch",
      type: "Player_Hair",
      singleFrame: true,
    });
    const list = JSON.parse(readFileSync(batch.details.manifest));
    assert.equal(list.items.length, page.details.total);
    assert.equal(decodePng(readFileSync(list.items[86].png)).height, 784);
    for (const action of ["preview", "batch"]) {
      const empty = await call({ action, type: "Nonexistent_group" });
      assert.equal(empty.details.status, "PASS");
      assert.equal(empty.details.success, 0);
    }
  },
);

test("preview samples the selected rectangle without leaking neighboring cells", async (t) => {
  const { sheet } = await import("../tools/asset-image.ts");
  const { encodePng } = await import("../.pi/lib/art-png.ts");
  const { mkdtempSync, rmSync, writeFileSync } = await import("node:fs");
  const { join } = await import("node:path");
  const { tmpdir } = await import("node:os");
  const temp = mkdtempSync(join(tmpdir(), "preview-frame-"));
  t.after(() => rmSync(temp, { recursive: true, force: true }));
  const png = join(temp, "sheet.png");
  const rgba = Buffer.alloc(16 * 16 * 4);
  for (let i = 0; i < 256; i++)
    rgba.writeUInt32BE(
      i >= 128 && i % 16 >= 8 ? 0x00ffaaff : 0xff0000ff,
      i * 4,
    );
  writeFileSync(png, encodePng({ width: 16, height: 16, rgba }));
  const row = { png, source: "vanilla", position: 1 };
  const normal = decodePng(sheet([row]).bytes);
  const cropped = decodePng(sheet([{ ...row, rect: [8, 8, 8, 8] }]).bytes);
  const pixel = (p, x, y) => p.rgba.readUInt32BE((y * p.width + x) * 4);
  assert.equal(pixel(normal, 145, 106), 0xff0000ff);
  assert.equal(pixel(cropped, 145, 106), 0x00ffaaff);
  assert.equal(pixel(cropped, 195, 152), 0x00ffaaff);
});
