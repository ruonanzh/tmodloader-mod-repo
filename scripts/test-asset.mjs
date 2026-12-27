import test from "node:test";
import assert from "node:assert/strict";
import { encodePng, decodePng } from "../.pi/lib/art-png.ts";
import { straightAlpha } from "../tools/asset-image.ts";
import { searchAssets } from "../.pi/lib/asset-search.ts";
import { addAssetNames } from "../.pi/lib/asset-table.ts";

test("related textures are searchable by both names without losing a direct match", async () => {
  const ids = [
    "Item_3333",
    "Acc_Back_9",
    "Tiles_0",
    "Tiles_15",
    "Wall_5",
    "Buff_2",
    "Mount_Bunny",
    "NPC_125",
    "NPC_126",
    "NPC_Head_Boss_0",
    "Player_Hair_65",
    "Gore_17",
    "Dust",
    "TownNPCs/Guide_Default",
    "NPC_Head_1",
    "UI/Bestiary/NPCs/NPC_13",
    "Armor_Legs_88",
    "Extra_113",
    "Tiles_91",
    "NPC_4",
    "UI/UI_BossBar",
    "UI/Cursor_2",
    "Wings_25",
    "Tree_Tops_0",
    "Projectile_375",
    "Buff_126",
    "Projectile_111",
    "Projectile_843",
  ];
  const rows = ids.map((id) => ({ key: "Images/" + id }));
  const aliases = {};
  await addAssetNames(
    process.cwd(),
    aliases,
    rows.map((row) => row.key),
  );
  for (const [id, en, zh] of [
    ["Acc_Back_9", "Hive Pack", "\u8702\u5de2\u80cc\u5305"],
    ["Tiles_0", "Dirt Block", "\u571f\u5757"],
    ["Tiles_15", "Wooden Chair", "\u6728\u6905"],
    ["Wall_5", "Gray Brick Wall", "\u7070\u7816\u5899"],
    ["Buff_2", "Regeneration", "\u518d\u751f"],
    ["Mount_Bunny", "Bunny Mount", "\u7ed2\u6bdb\u80e1\u841d\u535c"],
    ["Extra_113", "Witch's Broom", "\u5973\u5deb\u626b\u5e1a"],
    ["NPC_125", "The Twins", "\u53cc\u5b50\u9b54\u773c"],
    ["NPC_126", "The Twins", "\u53cc\u5b50\u9b54\u773c"],
    ["NPC_Head_Boss_0", "Eye of Cthulhu", "\u514b\u82cf\u9c81\u4e4b\u773c"],
    ["NPC_Head_1", "Guide", "\u5411\u5bfc"],
    ["TownNPCs/Guide_Default", "Guide", "\u5411\u5bfc"],
    ["Armor_Legs_88", "Robe", "\u957f\u888d"],
    [
      "UI/Bestiary/NPCs/NPC_13",
      "Eater of Worlds",
      "\u4e16\u754c\u541e\u566c\u602a",
    ],
    ["Player_Hair_65", "Hair 65", "\u53d1\u578b 65"],
    ["Gore_17", "Gore 17", "\u788e\u5757 17"],
    ["Dust", "Dust", "\u7c92\u5b50"],
    ["NPC_4", "Boss", "\u9996\u9886"],
    ["UI/UI_BossBar", "Boss health bar", "\u9996\u9886\u8840\u6761"],
    ["UI/Cursor_2", "Cursor 2", "\u5149\u6807 2"],
    ["Wings_25", "Wings", "\u7fc5\u8180"],
    ["Tree_Tops_0", "Tree top 0", "\u6811\u51a0 0"],
    ["Projectile_375", "Imp Staff", "\u5c0f\u9b3c\u6cd5\u6756"],
    ["Buff_126", "Imp Staff", "\u5c0f\u9b3c\u6cd5\u6756"],
    ["Projectile_111", "Carrot", "\u80e1\u841d\u535c"],
    ["Projectile_843", "Goldfish Kite", "\u91d1\u9c7c\u98ce\u7b5d"],
  ]) {
    for (const query of [en, zh]) {
      const hit = searchAssets(rows, aliases, query).find(
        (row) => row.key === "Images/" + id,
      );
      assert.equal(hit?.score, 100, query + " / " + id);
    }
  }
  assert.equal(
    searchAssets(rows, aliases, "Hive Pack")[0].key,
    "Images/Item_3333",
  );
  const last = aliases["Images/Tiles_91"].at(-1);
  const banner = searchAssets(rows, aliases, last).find(
    (row) => row.key === "Images/Tiles_91",
  );
  assert.ok(banner.names.includes(last));
  assert.ok(banner.names.length <= 6);
});

test("name search ranks all candidates before taking ten without pagination", async () => {
  const { default: register } =
    await import("../.pi/extensions/find-game-asset.ts");
  register({
    registerTool({ parameters }) {
      const schema = parameters.properties ?? parameters;
      assert("query" in schema);
      assert(!("page" in schema || "pageSize" in schema));
    },
  });
  const duck = "Images/Item_4032";
  const catacomb = "Images/Item_1417";
  const aliases = {
    [catacomb]: ["Catacomb"],
    ...Object.fromEntries(
      Array.from({ length: 12 }, (_, i) => [
        "Images/Item_" + i,
        ["Tackle Box " + i],
      ]),
    ),
    "Images/Item_4031": ["Roasted Bird"],
    "Images/Item_2123": ["Duck"],
    "Images/NPC_2123": ["Duck"],
    [duck]: ["RoastedDuck", "Roasted Duck", "\u70e4\u9e2d"],
  };
  const rows = Object.keys(aliases).map((key) => ({ key }));
  for (const [query, expected] of [
    ["Roasted Duck", 100],
    ["roast duck", 95],
    ["roast duck wrap", 63],
    ["Taco", 12],
    ["4032", 100],
    [duck, 100],
  ]) {
    const results = searchAssets(rows, aliases, query);
    assert.equal(results[0].score, expected, query);
    for (const [i, { score }] of results.entries()) {
      assert(Number.isInteger(score) && score >= 0 && score <= 100);
      if (i) assert(score <= results[i - 1].score);
    }
  }
  assert.equal(searchAssets(rows, aliases, "duck")[0].score, 100);
  assert.equal(
    searchAssets(rows, aliases, "duck").find((r) => r.key === duck).score,
    99,
  );
  assert(rows.every((r) => !("score" in r)));
  const search = (q, type) =>
    searchAssets(rows, aliases, q, type).map((r) => r.key);
  for (const query of [
    "roast duck",
    "roast duck wrap",
    "RoastedDuck",
    "ROASTED DUCK",
    "\u70e4\u9e2d",
  ]) {
    const results = search(query);
    assert.equal(results[0], duck);
    assert.equal(new Set(results).size, 10);
  }
  assert.equal(search("burritos").length, 10);
  assert(!search("Taco").includes(catacomb));
  assert.deepEqual(search("ducks", "npc"), ["Images/NPC_2123"]);
  assert.deepEqual(search("2123"), ["Images/Item_2123", "Images/NPC_2123"]);
  assert.deepEqual(search("Item_1"), ["Images/Item_1"]);
  assert.deepEqual(search("Images/Item_99999"), []);
  assert.deepEqual(search("99999"), []);
});

test("whole words and inflections outrank compound words and spelling guesses", () => {
  const rows = ["Iron Broadsword", "Swords", "Sword", "Sward"].map((key) => ({
    key,
  }));
  const names = Object.fromEntries(rows.map(({ key }) => [key, [key]]));
  assert.deepEqual(
    searchAssets(rows, names, "sword").map((r) => r.key),
    ["Sword", "Swords", "Iron Broadsword", "Sward"],
  );
});
test("Glow_1, zero alpha and unrecoverable channels", () => {
  const rgba = Buffer.from([13, 21, 65, 127, 0, 0, 0, 0, 190, 111, 10, 100]);
  assert.equal(straightAlpha(rgba), 1);
  assert.deepEqual(
    [...decodePng(encodePng({ width: 3, height: 1, rgba })).rgba],
    [26, 42, 131, 127, 0, 0, 0, 0, 255, 255, 26, 100],
  );
});

// Adapted from STS2 6a9e411 scripts/test-generate-2d-asset.mjs.
test("chat preview targets preserve spaces, parentheses, hashes and percent signs", async () => {
  const { previewMarkdown } = await import("../.pi/lib/asset-worker.ts");
  const path = ".preview/terraria-assets-v1/Character (Test) #1%/preview.png";
  const target =
    ".preview/terraria-assets-v1/Character%20%28Test%29%20%231%25/preview.png";
  assert.equal(
    previewMarkdown(path),
    "![Texture comparison](" +
      target +
      ")\n\n[Open texture comparison](" +
      target +
      ")",
  );
});

test("asset selection uses keys without an ID lookup", async () => {
  const { default: register } =
    await import("../.pi/extensions/find-game-asset.ts");
  let tool;
  register({
    registerTool(value) {
      tool = value;
    },
  });
  const fields = tool.parameters.properties ?? tool.parameters;
  assert.ok(!("id" in fields) && !("ids" in fields));
  for (const action of ["preview", "info", "extract", "batch"]) {
    await assert.rejects(
      tool.execute("", { action }),
      /INVALID_SELECTION: .*key/i,
    );
  }
  await assert.rejects(
    tool.execute("", {
      action: "preview",
      keys: Array(13).fill("Images/Item_1"),
    }),
    /INVALID_SELECTION/,
  );
});
