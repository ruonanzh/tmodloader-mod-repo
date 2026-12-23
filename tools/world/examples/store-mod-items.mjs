// Adapt the names, slots and top-left coordinates. The chest, rack and platter
// already exist in the WLD. Use one record per position and one item per slot.
import { open, save } from "../../../tools/world/edit.mjs";
import { tag } from "../../../tools/world/twld.mjs";

const world = await open(process.argv[2], { mod: true });
const mod = "MyMod";
const [x, y] = [100, 50];
const chest = world.wld.chests.chests.find(c => c.position.x === x && c.position.y === y);
let storage = world.twld.chests.find(c => c.x === x && c.y === y);
if (!storage) {
  storage = tag({ x, y, items: [] });
  world.twld.chests.push(storage);
}
for (const [index, name] of ["SunSword", "SunHelm"].entries()) {
  const slot = index + 1;
  chest.items[slot] = null;
  const i = storage.items.findIndex(item => item.slot === slot);
  storage.items[i < 0 ? storage.items.length : i] = tag({ slot, mod, name }, { slot: "short" });
}

// The display entity belongs to Terraria. Its item belongs to the current mod.
const entities = world.twld.tileEntities;
for (const [X, Y, name, item] of [
  [108, 50, "TEWeaponsRack", "SunSword"],
  [115, 50, "TEFoodPlatter", "StarCake"],
]) {
  const display = world.wld.tileEntities.entities.find(e => e.position.x === X && e.position.y === Y);
  display.item = { id: 0, prefix: 0, stack: 0 };
  const i = entities.findIndex(e => e.X === X && e.Y === Y);
  entities[i < 0 ? entities.length : i] = tag({
    mod: "Terraria", name, X, Y, data: { item: { mod, name: item } },
  }, { X: "short", Y: "short" });
}

await save(world);
