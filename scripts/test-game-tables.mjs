import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { renderTables } from "./export-game-tables.mjs";

const dir = new URL("../docs/game-data/", import.meta.url);
const read = (name) =>
  readFileSync(new URL(name, dir), "utf8").replaceAll("\r\n", "\n");
const rows = (name) => {
  const [head, ...body] = read(name + ".tsv")
    .trimEnd()
    .split("\n");
  const columns = head.split("\t");
  return body.map((line) => {
    const fields = line.split("\t");
    assert.equal(fields.length, columns.length, name);
    return Object.fromEntries(
      columns.map((key, index) => [key, fields[index]]),
    );
  });
};

test("published tables match the manifest and have unique IDs", () => {
  const manifest = JSON.parse(read("manifest.json"));
  for (const name of [
    "items",
    "npcs",
    "equipment",
    "enemies",
    "bosses",
    "recipes",
    "recipe-groups",
    "buffs",
    "tiles",
    "walls",
    "projectiles",
  ])
    assert.ok(manifest.tables[name], name);
  for (const [name, meta] of Object.entries(manifest.tables)) {
    const entries = rows(name);
    assert.ok(entries.length > 0);
    assert.equal(entries.length, meta.rows);
    assert.equal(new Set(entries.map((r) => r.id)).size, entries.length);
    assert.equal(
      createHash("sha256")
        .update(read(name + ".tsv"))
        .digest("hex"),
      meta.sha256,
    );
  }
});

test("item and NPC subsets retain base game identities", () => {
  const item = rows("items").find((x) => x.key === "Heart");
  assert.equal(item.pickup, "true");
  assert.ok(item.zh && item.en);
  assert.ok(
    rows("equipment").some(
      (x) => x.key === "DemonWings" && x.accessory === "true",
    ),
  );
  assert.ok(rows("enemies").some((x) => x.key === "BlueSlime"));
  assert.ok(rows("bosses").some((x) => x.key === "EyeofCthulhu"));
  assert.ok(!rows("enemies").some((x) => x.key === "Guide"));
});

test("recipes include groups, stations, conditions and loop registrations", () => {
  const all = rows("recipes");
  const torch = all.find((x) => x.key === "Torch" && x.quantity === "3");
  assert.match(torch.groups, /Wood/);
  assert.match(torch.ingredients, /Gel/);
  assert.ok(all.some((x) => x.key === "Fake_Chest"));
  assert.ok(
    all.some(
      (x) => x.key === "SwiftnessPotion" && x.stations.includes("Bottles"),
    ),
  );
  assert.ok(
    all.some(
      (x) => x.key === "BottledWater" && x.conditions.includes("NearWater"),
    ),
  );
});

test("an incomplete export is rejected before publishing", () => {
  assert.throws(() => renderTables({ items: [] }), /incomplete/i);
});

test("every terrain ID has bilingual display names, including tools and natural walls", () => {
  const tiles = rows("tiles"), walls = rows("walls");
  for (const r of [...tiles, ...walls]) {
    assert.ok(r.en?.trim() && /\p{Script=Han}/u.test(r.zh), r.key);
  }
  assert.equal(tiles.find(r => r.key === "LivingWood").zh, "\u751f\u547d\u6728");
  assert.equal(tiles.find(r => r.key === "LeafBlock").en, "Leaf Block");
  assert.equal(walls.find(r => r.key === "DirtUnsafe").zh, "\u5929\u7136\u571f\u5899");
  assert.equal(walls.find(r => r.key === "Dirt").en, "Dirt Wall");
});

test("terrain labels describe the block, not seeds, wands or character names", () => {
  const names = new Map(rows("tiles").map(t => [t.key, t]));
  assert.equal(names.get("HallowedGrass").en, "Hallowed Grass");
  assert.equal(names.get("Cloud").zh, "\u4e91\u5757");
  assert.equal(names.get("Cobalt").zh, "\u94b4\u77ff");
  for (const row of names.values()) assert.doesNotMatch(row.en, /\b(Seeds|Wand|Staff|Bucket)\b/);
});

test("new terrain without a unique label stops publication and lists affected keys", async () => {
  const { terrainNames } = await import("./terrain-names.mjs");
  const sample = {
    en: { map: {} }, zh: { map: {} },
    tiles: [{ id: 1, key: "NewTile" }], walls: [{ id: 1, key: "NewWall" }],
  };
  const items = ["A", "B"].map(en => ({ en, zh: en, createTile: 1, createWall: -1 }));
  assert.throws(() => terrainNames(sample, items), /NewTile ambiguous.*NewWall unmatched/);
});
