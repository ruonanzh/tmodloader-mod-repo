// Adapt the tile, placing item and position. Run a copy from your_mods/<project>/.preview/.
// The floor is at floorY. The space above it is clear.
import { readFileSync } from "node:fs";
import { open, save } from "../../../tools/world/edit.mjs";

const [manifest, x, y] = process.argv.slice(2);
const world = await open(manifest, { mod: true });
const objects = JSON.parse(readFileSync(new URL("./tile-objects.json", import.meta.url), "utf8"));
const name = "MyMod/TrailWorkbench";
const object = objects[name];
const item = object.items.find(i => i.name === "MyMod/TrailWorkbenchItem");
const style = object.styles.find(s => s.style === item.style);
const left = Number(x);
const top = Number(y) - style.height;

style.frames.forEach((row, dy) => {
  row.forEach(([frameX, frameY], dx) => {
    world.modTiles.set(`${left + dx},${top + dy}`, { name, frameX, frameY });
  });
});

await save(world);
