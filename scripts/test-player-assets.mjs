import assert from "node:assert/strict";
import { cpSync, mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import test from "node:test";
import { decodePng, encodePng } from "../.pi/lib/art-png.ts";
import { playerAssets } from "../tools/player/assets.mjs";

const runtime = {
  skip: !process.env.PI_DESKTOP_DOTNET && "Pi Desktop runtime is required",
};
const rgba = Buffer.from([24, 48, 100, 128]);
const art = encodePng({ width: 1, height: 1, rgba });

function texture() {
  const reader = Buffer.from("Microsoft.Xna.Framework.Content.Texture2DReader");
  const geometry = Buffer.alloc(20);
  [0, 1, 1, 1, rgba.length].forEach((value, i) => geometry.writeInt32LE(value, 4 * i));
  const bytes = Buffer.concat([
    Buffer.from([0x58, 0x4e, 0x42, 0x77, 5, 0, 0, 0, 0, 0, 1, reader.length]),
    reader,
    Buffer.from([0, 0, 0, 0, 0, 1]),
    geometry,
    rgba,
  ]);
  bytes.writeInt32LE(bytes.length, 6);
  return bytes;
}

function fixture(t) {
  const root = mkdtempSync(join(tmpdir(), "tml player assets "));
  const contentDir = join(root, "Terraria Content");
  const projectDir = join(root, "project");
  t.after(() => rmSync(root, { recursive: true, force: true }));
  function write(path, bytes) {
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, bytes);
  }
  for (const name of ["Item_8", "Item_3507", "Buff_2"])
    write(join(contentDir, "Images", name + ".xnb"), texture());
  const modRoot = join(projectDir, "src", "ProjectMod");
  return { contentDir, projectDir, modRoot, root, write };
}

test("vanilla items, research, prefixes and buffs keep their original summary values", runtime, async (t) => {
  const options = fixture(t);
  const item = { id: 3507, slot: 0, stack: 1, prefix: 36, favorited: true };
  const torch = { id: 8, slot: 10, stack: 91, prefix: 0 };
  const research = { id: 8, count: 100 };
  const buff = { id: 2, time: 900, slot: 4 };
  const fields = ["armor", "dye", "miscEquips", "miscDyes", "bank", "bank2", "bank3", "bank4"];
  const summary = { inventory: [item], research: [research], buffs: [buff] };
  for (const field of fields) summary[field] = [torch];

  const zh = await playerAssets(summary, { ...options, lang: "zh" });
  const en = await playerAssets(summary, { ...options, lang: "en" });
  const zhItem = zh.items.inventory[0];
  assert.deepEqual(zhItem, { ...item, icon: zhItem.icon, label: "\u94dc\u77ed\u5251", prefixLabel: "\u9510\u5229" });
  assert.equal(en.items.inventory[0].label, "Copper Shortsword");
  assert.equal(en.items.inventory[0].prefixLabel, "Keen");
  assert.equal(en.buffs[0].label, "Regeneration");
  assert.equal(zh.buffs[0].label, "\u518d\u751f");
  assert.equal(zh.buffs[0].time, 900);
  assert.deepEqual(zh.items.research[0], { ...research, icon: zh.items.armor[0].icon, label: "\u706b\u628a" });
  for (const field of fields)
    assert.deepEqual(zh.items[field][0], { ...torch, icon: zh.items.research[0].icon, label: "\u706b\u628a" });
  const icon = decodePng(zhItem.icon);
  assert.deepEqual([icon.width, icon.height, ...icon.rgba], [1, 1, 48, 96, 199, 128]);
  assert.deepEqual(zh.warnings, []);
  assert.deepEqual(en.warnings, []);
  assert.deepEqual(summary.inventory, [item]);
  assert.equal(Object.hasOwn(item, "icon"), false);
});

test("player icons use loader overrides and fall back per texture", runtime, async (t) => {
  const options = fixture(t);
  const overlay = join(options.root, "loader", "Content");
  const input = { inventory: [{ id: 8 }, { id: 3507 }], buffs: [{ id: 2 }] };
  const base = await playerAssets(input, options);
  const bytes = texture();
  bytes.set([255, 0, 0, 255], bytes.length - 4);
  for (const key of ["Item_8", "Buff_2"]) options.write(join(overlay, "Images", key + ".xnb"), bytes);
  const result = await playerAssets(input, { ...options, contentDirs: [overlay, options.contentDir] });
  assert.deepEqual([...decodePng(result.buffs[0].icon).rgba], [255, 0, 0, 255]);
  assert.deepEqual(result.items.inventory[0].icon, result.buffs[0].icon);
  assert.deepEqual(result.items.inventory[1].icon, base.items.inventory[1].icon);
});

test("project custom content resolves local PNGs, literal reuse and localized names", runtime, async (t) => {
  const options = fixture(t);
  const { modRoot, write, projectDir } = options;
  write(join(modRoot, "Items", "Keepsake.cs"), `namespace ProjectMod.Items;
    public class Keepsake : ModItem { }`);
  write(join(modRoot, "Items", "Keepsake.png"), art);
  write(join(modRoot, "Many.cs"), `namespace ProjectMod;
    public class Other : ModItem { public override string Texture => "Terraria/Images/Item_3507"; }
    // public class Glow : ModBuff { public override string Texture => "Wrong"; }
    public class Glow : ModBuff { public override string Texture => "ProjectMod/Art/Glow"; }`);
  write(join(modRoot, "Art", "Glow.png"), art);
  write(join(modRoot, "Localization", "en-US.hjson"), `Mods: {
    ProjectMod: {
      Items: { Keepsake: {
        DisplayName: Handcrafted Keepsake
      } }
      Buffs: { Glow: { DisplayName: "A Warm Glow" } }
    }
  }`);
  write(join(modRoot, "Localization", "zh-Hans_Mods.ProjectMod.Items.hjson"),
    `Keepsake: { DisplayName: "\u7eaa\u5ff5\u54c1" }`);
  const fixtureMod = "LabPlayerFixture";
  cpSync(new URL("./fixtures/LabPlayerFixture", import.meta.url), join(projectDir, "src", fixtureMod), { recursive: true });
  const summary = {
    inventory: [
      { id: 6000, mod: "ProjectMod", name: "Keepsake", slot: 0 },
      { id: 6001, mod: fixtureMod, name: "FixtureItem", slot: 1 },
    ],
    buffs: [
      { id: 400, mod: "ProjectMod", name: "Glow", time: 150 },
      { id: 401, mod: fixtureMod, name: "FixtureBuff", time: 500 },
    ],
  };
  const result = await playerAssets(summary, { ...options, lang: "zh" });
  assert.deepEqual(result.items.inventory.map(({ label }) => label), ["\u7eaa\u5ff5\u54c1", "LabPlayerFixture/FixtureItem"]);
  assert.deepEqual(result.buffs.map(({ label }) => label), ["A Warm Glow", "LabPlayerFixture/FixtureBuff"]);
  for (const entry of [result.items.inventory[0], result.buffs[0]])
    assert.deepEqual(decodePng(entry.icon).rgba, rgba);
  for (const entry of [result.items.inventory[1], result.buffs[1]])
    assert.deepEqual([...decodePng(entry.icon).rgba], [48, 96, 199, 128]);
});

test("missing or ambiguous icons preserve labels and cannot read outside the project", async (t) => {
  const options = fixture(t);
  const { modRoot, contentDir, root, write } = options;
  write(join(modRoot, "Works.cs"), `namespace ProjectMod;
    public class Works : ModItem { public override string Texture => "ProjectMod/Escape/Secret"; }
    public class Scripted : ModBuff { public override string Texture => ChooseTexture(); }`);
  write(join(modRoot, "Scripted.png"), art);
  write(join(root, "private", "Secret.png"), art);
  symlinkSync(join(root, "private"), join(modRoot, "Escape"), "junction");
  write(join(contentDir, "Images", "Item_1.xnb"), "not an XNB");
  const result = await playerAssets({
    inventory: [
      { id: 1, slot: 0, prefix: 110 },
      { id: 8, slot: 1, mod: "ProjectMod", name: "Works" },
      { id: 8, slot: 2, mod: "../../private", name: "Works" },
      { id: 8, slot: 3, mod: "Unknown", name: "External" },
    ],
    buffs: [{ id: 2, mod: "ProjectMod", name: "Scripted" }],
  }, { ...options, lang: "en" });
  assert.deepEqual(result.items.inventory.map(({ label, icon }) => [label, icon]), [
    ["Iron Pickaxe", null], ["ProjectMod/Works", null], ["../../private/Works", null], ["Unknown/External", null],
  ]);
  assert.equal(result.items.inventory[0].prefixLabel, "Prefix #110");
  assert.equal(result.buffs[0].icon, null);
  assert.deepEqual(result.items.research, []);
  assert.deepEqual(result.warnings, ["Item and buff artwork is unavailable."]);
});
