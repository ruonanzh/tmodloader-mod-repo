import assert from "node:assert/strict";
import { test } from "node:test";
import { resolveGear } from "../tools/player/gear.mjs";

function equipment(...entries) {
  return entries.map(([slot, id]) => ({ slot, id, stack: 1 }));
}

test("maps classic armor item IDs to character textures", () => {
  const copper = resolveGear({ armor: equipment([0, 89], [1, 80], [2, 76]) });
  assert.deepEqual([copper.head.texture, copper.body.texture, copper.legs.texture],
    ["Armor_Head_1", "Armor/Armor_1", "Armor_Legs_1"]);
  assert.equal(copper.features.hideHead, false);
  assert.equal(copper.features.hairMode, "hide");
  assert.equal(copper.features.missingHand, false);
  assert.equal(copper.features.missingArm, true);
  assert.equal(copper.body.composite, true);
  assert.deepEqual(copper.warnings, []);

  const gold = resolveGear({ skinVariant: 4, armor: equipment([0, 92], [1, 83], [2, 79]) });
  assert.deepEqual([gold.head.texture, gold.body.texture, gold.legs.texture],
    ["Armor_Head_4", "Armor/Armor_4", "Armor_Legs_4"]);
});

test("chooses vanity per slot, including the zero-slot Familiar set", () => {
  const gear = resolveGear({
    armor: equipment([10, 239], [1, 82], [12, 241], [2, 78], [0, 91], [11, 240]),
  });
  assert.deepEqual([gear.head.texture, gear.body.texture, gear.legs.texture],
    ["Armor_Head_15", "Armor/Armor_10", "Armor_Legs_10"]);
  assert.deepEqual([gear.head.source, gear.body.source, gear.legs.source], ["vanity", "vanity", "vanity"]);
  assert.equal(gear.features.hairMode, "hat");

  const familiar = resolveGear({
    armor: equipment([0, 89], [1, 80], [2, 76], [10, 271], [11, 269], [12, 270]),
  });
  assert.deepEqual([familiar.head.slot, familiar.body.slot, familiar.legs.slot], [0, 0, 0]);
  assert.deepEqual([familiar.head.texture, familiar.body.texture, familiar.legs.texture], [null, null, null]);
  assert.equal(familiar.features.hairMode, "full");
});

test("uses robe extensions and gender-specific vanity variants", () => {
  const wizard = resolveGear({ armor: equipment([0, 238], [1, 1286], [12, 79]) });
  assert.equal(wizard.features.robe, true);
  assert.equal(wizard.features.hairMode, "hat");
  assert.equal(wizard.features.tallHat, true);
  assert.deepEqual(wizard.legs, { itemId: 1286, slot: 95, texture: "Armor_Legs_95", source: "armor" });

  const mystic = { armor: equipment([10, 3786], [11, 2279]) };
  const male = resolveGear({ ...mystic, skinVariant: 8 });
  const female = resolveGear({ ...mystic, skinVariant: 9 });
  assert.deepEqual([male.head.slot, female.head.slot, male.legs.slot, female.legs.slot], [201, 202, 101, 102]);
  assert.equal(female.legs.source, "vanity");
  assert.equal(resolveGear({ armor: equipment([2, 1934]) }).legs.slot, 120);
  assert.equal(resolveGear({ skinVariant: 4, armor: equipment([2, 1934]) }).legs.slot, 84);
});

test("preserves ordinary clothing and skins when visible gear is absent", () => {
  const empty = resolveGear({});
  assert.deepEqual([empty.head, empty.body, empty.legs], [null, null, null]);
  assert.equal(empty.features.hairMode, "full");
  assert.equal(empty.features.missingHand, true);

  const reaper = resolveGear({ armor: equipment([1, 1820]) });
  assert.equal(reaper.legs.slot, 165);
  assert.equal(reaper.features.hideTopSkin, true);
  assert.equal(reaper.features.hideBottomSkin, true);
  assert.equal(reaper.features.robe, true);
});

test("keeps vanilla fallback gear when equipped mod content cannot be drawn", () => {
  const gear = resolveGear({ armor: [
    ...equipment([0, 88], [1, 80], [11, 8], [2, 9999]),
    { slot: 10, id: 89, mod: "TestMod", name: "FancyHat", stack: 1 },
  ] });
  assert.equal(gear.head.texture, "Armor_Head_11");
  assert.equal(gear.body.texture, "Armor/Armor_1");
  assert.equal(gear.legs, null);
  assert.equal(gear.warnings.length, 2);
  assert.match(gear.warnings[0], /head.*TestMod\/FancyHat/);
  assert.match(gear.warnings[1], /legs.*9999/);
  const hidden = resolveGear({ armor: [
    { slot: 0, id: 9999, mod: "TestMod", name: "FancyHat" },
    ...equipment([10, 89]),
  ] });
  assert.equal(hidden.head.texture, "Armor_Head_1");
  assert.deepEqual(hidden.warnings, []);
});
