// Run a copy from the project's .preview/ after exporting placement data.
// Adapt the top-left coordinates and the entity's data to its C# LoadData method.
import { readFileSync } from "node:fs";
import { open, save } from "../../../tools/world/edit.mjs";
import { tag } from "../../../tools/world/twld.mjs";

const world = await open(process.argv[2], { mod: true });
const objects = JSON.parse(readFileSync(new URL("./tile-objects.json", import.meta.url), "utf8"));
const name = "MyMod/CrystalAltar";
const style = objects[name].styles[0];
const entities = world.twld.tileEntities;

for (const [X, Y, energy] of [[120, 50, 50], [126, 50, 80]]) {
  style.frames.forEach((row, dy) => row.forEach(([frameX, frameY], dx) => {
    const key = `${X + dx},${Y + dy}`;
    world.modTiles.set(key, { name, frameX, frameY });
    world.modWalls.set(key, { name: "MyMod/CrystalWall" });
  }));
  const i = entities.findIndex(e => e.X === X && e.Y === Y);
  entities[i < 0 ? entities.length : i] = tag({
    mod: "MyMod", name: "AltarEntity", X, Y, data: { energy },
  }, { X: "short", Y: "short" });
}

await save(world);
