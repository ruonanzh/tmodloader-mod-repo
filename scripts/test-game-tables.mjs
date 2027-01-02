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
    "asset-frames",
    "mechanisms",
    "statues",
    "tracks",
  ])
    assert.ok(manifest.tables[name], name);
  for (const [name, meta] of Object.entries(manifest.tables)) {
    if (name === "tile-objects" || name === "terrain-frames") continue;
    const entries = rows(name);
    assert.ok(entries.length > 0);
    assert.equal(entries.length, meta.rows);
    const keys = entries.map(r => {
      if (name === "mechanisms") return [r.tileId, r.frameX, r.frameY].join(",");
      if (name === "statues") return [r.tileId, r.style].join(",");
      return r.frame ?? r.id ?? r.key;
    });
    assert.equal(new Set(keys).size, entries.length, name);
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

test("NPC frame counts follow the base type across variants and filtered tables", () => {
  const npcs = rows("npcs");
  const byId = new Map(npcs.map(n => [n.id, n]));
  assert.equal(byId.get("359").npcFrameCount, "6"); // Snail
  assert.equal(byId.get("1").npcFrameCount, "2"); // Blue Slime
  assert.equal(byId.get("4").npcFrameCount, "6"); // Eye of Cthulhu
  for (const npc of npcs) {
    assert.match(npc.npcFrameCount, /^[1-9]\d*$/, npc.key);
    assert.equal(npc.npcFrameCount, byId.get(npc.type).npcFrameCount, npc.key);
  }
  for (const table of ["enemies", "bosses"]) {
    for (const npc of rows(table))
      assert.equal(npc.npcFrameCount, byId.get(npc.id).npcFrameCount, npc.key);
  }
});

test("equipment includes the worn accessory slots without expanding unrelated tables", () => {
  const equipment = new Map(rows("equipment").map(item => [item.key, item]));
  const slots = [
    "handOnSlot", "handOffSlot", "backSlot", "frontSlot", "shoeSlot", "waistSlot",
    "shieldSlot", "neckSlot", "faceSlot", "balloonSlot", "beardSlot",
  ];
  for (const slot of slots) {
    assert.ok([...equipment.values()].some(item => Number(item[slot]) > 0), slot);
    assert.equal(equipment.get("GoldCrown")[slot], "-1", slot);
  }
  assert.equal(equipment.get("HiveBackpack").backSlot, "9");
  assert.equal(equipment.get("FinWings").wingSlot, "25");
  assert.equal(equipment.get("PowerGlove").handOnSlot, "10");
  assert.equal(equipment.get("PowerGlove").handOffSlot, "5");
  for (const table of ["items", "foods"]) assert.ok(!("backSlot" in rows(table)[0]));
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

test("placement records describe each cell and distinguish furniture directions", () => {
  const objects = JSON.parse(read("tile-objects.json"));
  const tiles = rows("tiles");
  const items = rows("items");
  const meta = JSON.parse(read("manifest.json")).tables["tile-objects"];
  assert.equal(meta.rows, Object.keys(objects).length);
  assert.equal(meta.sha256, createHash("sha256").update(read("tile-objects.json")).digest("hex"));
  for (const [key, obj] of Object.entries(objects)) {
    assert.equal(key, "Terraria/" + tiles[obj.id].key);
    assert.equal(String(obj.frameImportant), tiles[obj.id].frameImportant);
    for (const s of obj.styles) {
      assert.equal(s.frames.length, s.height, key);
      assert.equal(s.coordinateHeights.length, s.height, key);
      const [x, y] = s.frames[0][0];
      let top = y;
      for (const [i, row] of s.frames.entries()) {
        assert.equal(row.length, s.width, key);
        assert.ok(row.every(pair => pair.length === 2 && pair.every(Number.isInteger)), key);
        for (const [j, frame] of row.entries())
          assert.deepEqual(frame, [x + j * (s.coordinateWidth + s.coordinatePadding), top], key);
        top += s.coordinateHeights[i] + s.coordinatePadding;
      }
    }
  }
  for (const [name, w, h] of [["Tables",3,2], ["Chairs",1,2], ["Beds",4,2],
    ["WorkBenches",2,1], ["ClosedDoor",1,3], ["OpenDoor",2,3]]) {
    const { styles } = objects["Terraria/" + name];
    assert.deepEqual([styles[0].width, styles[0].height], [w, h], name);
    if (["Chairs", "Beds", "OpenDoor"].includes(name)) {
      const left = styles.find(s => !s.style && s.direction === "PlaceLeft");
      const right = styles.find(s => !s.style && s.direction === "PlaceRight");
      assert.notDeepEqual(left.frames, right.frames, name);
    }
  }
  assert.deepEqual(objects["Terraria/WorkBenches"].styles[0].frames, [[[0, 0], [18, 0]]]);
  assert.deepEqual(objects["Terraria/WorkBenches"].styles[0].coordinateHeights, [18]);
  const altar = objects["Terraria/DemonAltar"].styles[0];
  assert.equal(altar.coordinateWidth, 16);
  assert.deepEqual(altar.coordinateHeights, [16, 18]);
  assert.equal(altar.coordinatePadding, 2);
  assert.equal(objects["Terraria/ClosedDoor"].styles[0].anchorTop.width, 1);
  for (const i of items.filter(i => Number(i.createTile) >= 0)) {
    assert.ok(Number.isInteger(Number(i.placeStyle)), i.key);
    const obj = objects["Terraria/" + tiles[Number(i.createTile)].key];
    if (obj) assert.ok(obj.styles.some(s => s.style === Number(i.placeStyle)), i.key);
  }
});

test("open doors use the native hinge axis across the style wrap", () => {
  const { styles } = JSON.parse(read("tile-objects.json"))["Terraria/OpenDoor"];
  for (const [style, direction, x, y] of [
    [0, "PlaceLeft", 36, 0],
    [0, "PlaceRight", 0, 0],
    [48, "PlaceLeft", 108, 648],
    [48, "PlaceRight", 72, 648],
  ]) {
    const variant = styles.find(s => s.style === style && s.direction === direction);
    assert.deepEqual(variant.frames[0][0], [x, y]);
  }
});

test("each tile placement variant occupies one complete JSON line", () => {
  const text = read("tile-objects.json");
  const styles = Object.values(JSON.parse(text)).flatMap(tile => tile.styles);
  const lines = text.split("\n").filter(line => line.includes('"style":'));
  assert.equal(lines.length, styles.length);
  for (const [i, line] of lines.entries())
    assert.deepEqual(JSON.parse(line.trim().replace(/,$/, "")), styles[i]);
});

test("mod objects use the vanilla layout and retain placing item keys", async () => {
  const { renderObjects } = await import("../tools/world/export-objects.ts");
  const vanilla = JSON.parse(read("tile-objects.json"));
  const mod = {
    "Studio/Brick": { id: 699, frameImportant: false, items: [], styles: [] },
    "Studio/Seat": {
      ...vanilla["Terraria/Chairs"],
      id: 700,
      items: [{ name: "Studio/SeatItem", style: 2 }],
    },
  };
  const text = renderObjects(mod);
  assert.deepEqual(JSON.parse(text), mod);
  assert.equal(text.split("\n").filter(s => s.trimStart().startsWith('{"style":')).length,
    mod["Studio/Seat"].styles.length);
  assert.deepEqual(JSON.parse(renderObjects({})), {});
});

test("vanilla furniture lists its save record once per tile type", () => {
  const objects = JSON.parse(read("tile-objects.json"));
  const records = new Map(Object.values(objects).filter(o => o.record).map(o => [o.id, o.record]));
  assert.equal(records.size, 15);
  for (const id of [21, 467, 88]) assert.deepEqual(records.get(id), { kind: "Chest" });
  for (const id of [55, 85, 425, 573]) assert.deepEqual(records.get(id), { kind: "Sign" });
  const entities = [
    [378, "TETrainingDummy"], [395, "TEItemFrame"], [423, "TELogicSensor"],
    [470, "TEDisplayDoll"], [471, "TEWeaponsRack"], [475, "TEHatRack"],
    [520, "TEFoodPlatter"], [597, "TETeleportationPylon"],
  ];
  entities.forEach(([id, name], type) =>
    assert.deepEqual(records.get(id), { kind: "TileEntity", type, name }));
  assert.ok(!("record" in objects["Terraria/Chairs"]));
});

test("item tables preserve the runtime deprecation flag independently of food status", () => {
  const items = new Map(rows("items").map(item => [item.id, item]));
  for (const item of items.values())
    assert.match(item.deprecated, /^(true|false)$/, item.key);
  for (const table of ["foods", "equipment"])
    for (const item of rows(table))
      assert.equal(item.deprecated, items.get(item.id).deprecated, item.key);
  const food = new Map(rows("foods").map(item => [item.key, item]));
  assert.equal(food.get("ApplePieSlice").deprecated, "true");
  assert.equal(food.get("ApplePie").deprecated, "false");
});

test("trap directions, timers and routing use saved frames and separate tick values", () => {
  const devices = rows("mechanisms");
  const traps = devices.filter(row => row.tileId === "137");
  for (const item of rows("items").filter(row => row.createTile === "137")) {
    const matching = traps.filter(row => row.key === item.key && row.style === item.placeStyle);
    assert.deepEqual(matching.map(r => r.variant).sort(), ["Down", "Left", "Right", "Up"]);
    assert.ok(matching.every(r => +r.frameY === +item.placeStyle * 18 && +r.cooldownTicks > 0));
  }
  const spear = traps.find(r => r.key === "SpearTrap" && r.variant === "Right");
  const timer = devices.find(r => r.key === "Timer1Second");
  assert.deepEqual([spear.frameX, spear.cooldownTicks, timer.intervalTicks], ["72", "90", "60"]);
  assert.equal(timer.cooldownTicks, "");
  assert.deepEqual(devices.filter(r => r.key === "WirePipe").map(r => +r.frameX).sort((a,b) => a-b), [0,18,36]);
  const geysers = devices.filter(r => r.key === "GeyserTrap");
  const layouts = JSON.parse(read("tile-objects.json"))["Terraria/GeyserTrap"].styles;
  assert.deepEqual(geysers.map(r => +r.frameX), layouts.map(s => s.frames[0][0][0]));
});

test("wired statues resolve to item styles and possible spawn targets", () => {
  const statues = rows("statues");
  const items = rows("items"), npcs = rows("npcs");
  for (const s of statues) {
    const item = items.find(i => i.key === s.key);
    assert.deepEqual([s.tileId, s.style], [item.createTile, item.placeStyle]);
    if (!["SpawnNPC", "SpawnItem"].includes(s.effect)) continue;
    const targets = s.effect === "SpawnNPC" ? npcs : items;
    for (const key of s.target.split("|")) assert.ok(targets.some(r => r.key === key), s.key);
  }
  const heart = statues.find(r => r.key === "HeartStatue");
  assert.deepEqual([heart.target, heart.cooldownTicks], ["Heart", "600"]);
  assert.equal(statues.find(r => r.key === "KingStatue").effect, "TeleportNPC");
  assert.equal(statues.find(r => r.key === "BirdStatue").target.split("|").length, 3);
  assert.ok(!statues.some(r => r.key === "AngelStatue"));
});

test("track IDs identify routes, pressure plates, ends and boost directions", () => {
  const tracks = new Map(rows("tracks").map(r => [+r.frame, r]));
  assert.deepEqual([tracks.get(1).left, tracks.get(1).right], ["Middle", "Middle"]);
  assert.deepEqual([tracks.get(6).left, tracks.get(6).right], ["Middle", "Top"]);
  assert.equal(tracks.get(21).type, "Pressure");
  assert.equal(tracks.get(24).end, "Bouncy");
  assert.deepEqual([tracks.get(30).boost, tracks.get(31).boost], ["Right", "Left"]);
  assert.ok(!tracks.has(36)); // Decoration, not a track.
});

test("terrain samples cover solid unframed tiles and walls from the current loader", () => {
  const { tiles, walls, patterns, soils, truncatesWalls } = JSON.parse(read("terrain-frames.json"));
  const terrain = rows("tiles").filter(t => t.solid === "true" && t.frameImportant === "false");
  assert.deepEqual(Object.keys(tiles), terrain.map(t => t.id));
  assert.deepEqual(Object.keys(walls), rows("walls").map(w => w.id));
  assert.deepEqual([soils[2], soils[60], soils[633], soils[512]], [0, 59, 57, 38]);
  assert.deepEqual(truncatesWalls, [54]); // tML uses WallsMergeWith.
  for (const [ids, neighbors] of [[tiles, 8], [walls, 4]]) {
    for (const id of new Set(Object.values(ids))) {
      const { width, height, radix, index, variants } = patterns[id];
      const codes = Buffer.from(index, "base64");
      assert.equal(codes.length, width * height * radix ** neighbors);
      assert.ok(codes.every(code => variants[code]?.length === 3));
      for (const choices of variants)
        for (const [x, y] of choices) assert.ok(x >= 0 && y >= 0);
    }
  }
  assert.equal(patterns[tiles[2]].radix, 3);
  assert.equal(patterns[tiles[0]].radix, 3);
  for (const [id, w, h] of [[1, 3, 3], [146, 3, 12], [224, 6, 6]]) {
    const p = patterns[walls[id]];
    assert.deepEqual([p.width, p.height], [w, h]);
  }
});

test("tML frame lookup respects diagonal neighbors, glass, and coordinate phase", async () => {
  const { frameChoices } = await import("../.pi/lib/terrain-frames.ts");
  const corner = (diagonal) => (x, y) => ({
    blockId: (x === 20 && y === 19) || (x === 21 && y === 20) ||
      (diagonal && x === 21 && y === 19) ? 385 : undefined,
  });
  assert.deepEqual(frameChoices("tiles", 385, 20, 20, corner(false))[0], [234, 36]);
  assert.deepEqual(frameChoices("tiles", 385, 20, 20, corner(true))[0], [0, 72]);
  const wall = (x) => x === 67 ? { blockId: 54 } : { wallId: 5 };
  assert.deepEqual(frameChoices("walls", 5, 66, 66, wall)[0], [216, 72]);
  assert.deepEqual(frameChoices("walls", 5, 67, 66, () => ({wallId: 5}))[0], [36, 36]);
  assert.equal(frameChoices("tiles", 518, 20, 20, corner(false)), undefined);
});

test("static drawing data follows the loader's layouts and uses a single cage pose", () => {
  const { tracks, furniture, tiles, walls } = JSON.parse(read("terrain-frames.json"));
  const meta = JSON.parse(read("manifest.json")).tables["terrain-frames"];
  assert.equal(meta.rows, tracks.length + Object.keys(furniture).length + Object.keys(tiles).length + Object.keys(walls).length);
  assert.equal(meta.sha256, createHash("sha256").update(read("terrain-frames.json")).digest("hex"));
  for (const { frame } of rows("tracks")) assert.ok(tracks[frame]);
  for (const obj of Object.values(JSON.parse(read("tile-objects.json")))) {
    if (!obj.frameImportant) continue;
    const { index, offsets } = furniture[obj.id];
    const cells = Buffer.from(index, "base64");
    assert.equal(cells.length, obj.styles.reduce((n, s) => n + s.width * s.height, 0));
    assert.ok(cells.every(i => offsets[i]?.length === 5));
  }
  for (const id of [275, 282, 288]) {
    assert.ok(furniture[id].offsets.every(([,dy]) => dy === 0), id);
  }
});
