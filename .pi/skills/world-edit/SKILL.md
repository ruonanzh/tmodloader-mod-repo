---
name: world-edit
description: Inspect or edit a selected world with JavaScript. Use for World Editor selections, terrain, buildings, wiring, minecart tracks and placement of vanilla or custom content.
---

# World editing

For a new world or a seed search, follow [world generation](../world-generation/SKILL.md).

Use the [game tables](../../../docs/game-data/INDEX.md) for vanilla content.
For new content, follow [tiles and furniture](../tile/SKILL.md),
[items](../item/SKILL.md) and the relevant [art skill](../2d-art/SKILL.md).
Use the mod's definitions and exported layouts to place the new content.
Use the mod's C# code for custom behavior.

## View the world

Use `view_world` to inspect the working world without starting the game.
Save PNG previews in the bound project.

The numbered `.txt` files in `view/` contain encoded map data
for the World Editor. Do not read them as text.

### Map

View the whole world to find terrain and plan the layout.

`view_world`

```json
{
  "world": "your_mods/star/worlds/<id>/project.world.json"
}
```

Inspect a region around a selected location.

`view_world`

```json
{
  "world": "your_mods/star/worlds/<id>/project.world.json",
  "x": 2100,
  "y": 250,
  "width": 600,
  "height": 360,
  "out": "your_mods/star/.preview/island_v1.png"
}
```

### Texture preview

Use texture mode to inspect tracks, furniture and content from the current mod.

The preview uses furniture layouts recorded during world
generation or saving.
Custom drawing code can change the result in the game.

View the spawn area.

`view_world`

```json
{
  "world": "your_mods/star/worlds/<id>/project.world.json",
  "mode": "texture"
}
```

Example: inspect two crystal altars and their surroundings.

`view_world`

```json
{
  "world": "your_mods/atlas/worlds/<id>/project.world.json",
  "mode": "texture",
  "x": 2130,
  "y": 300,
  "width": 24,
  "height": 12
}
```

Check the appearance of a castle.

`view_world`

```json
{
  "world": "your_mods/star/worlds/<id>/project.world.json",
  "mode": "texture",
  "x": 2100,
  "y": 200,
  "width": 100,
  "height": 60,
  "out": "your_mods/star/.preview/castle_v1.png"
}
```

Use the previews to review the design and adjust it when needed.

Texture previews use static sprites and approximate lighting.
Describe them as offline previews when sharing them with the player.

## Open the world

Keep your JavaScript in the bound project's `.preview/` directory.

Use `open` with `project.world.json` to inspect or edit a selected
world. Call `save` only when you want to save changes.

If several worlds match the request, ask which one to edit.

Example — read the spawn point, world size and layer heights.

```js
import { open } from "../../../tools/world/edit.mjs";

const world = await open(process.argv[2]);
const { spawnTileX: x, spawnTileY: y, worldSurface, rockLayer } =
  world.wld.header;
const tiles = world.wld.worldTiles.tiles;

console.log({
  x, y, width: tiles.width, height: tiles.height,
  worldSurface, rockLayer
});
```

```sh
node your_mods/star/.preview/inspect.mjs "your_mods/star/worlds/<id>/project.world.json"
```

Keep the existing ID when editing a preset. Use a new ID and a distinct display name when creating another preset.
If the player sends a World Editor selection, use the supplied manifest and rectangle.

The player can paint, erase, fill and sample tiles, walls and
liquids in the World Editor. Each operation affects the selected
layer. The player can undo and redo edits before saving.

`world.wld` contains the vanilla world. `world.twld` contains tModLoader data.
A modded tile or item can look empty in `.wld` alone.

Use `world.modTiles` and `world.modWalls` to read and edit Mod tiles and walls.
Both are JavaScript maps with `"x,y"` keys. Use full names such as
`MyMod/TrailWorkbench`. Numeric Mod IDs can change after a rebuild.

See the [world data guide](../../../tools/world/README.md#apply-persistent-edits-from-a-script)
and the [game tables](../../../docs/game-data/INDEX.md).

To add the project's mod to an existing world, run `validate_mod`
and open the world with `mod: true`.

```js
const world = await open(manifest, { mod: true });
```

After recompiling the same mod, use its current validated build.

## Propose an edit

For a new design or a change to a confirmed design, present the plan with
[Mod Page](../mod-page/SKILL.md). Wait for the player to confirm before
editing the working world. For questions, inspect the world and answer
from the evidence.

## Inspect or edit

Write your own JavaScript to analyze or change the world.
Coordinates start at zero and increase right and down.
An absent `blockId` means air in the vanilla layer. `blockId: 0` means Dirt.
A mod tile can occupy the same cell.

Example: count blocks, walls and liquids in a World Editor selection.
Use the manifest and rectangle from the player's message.

```sh
node tools/world/examples/inspect-area.mjs "your_mods/star/worlds/<id>/project.world.json" 100 50 2 2
```

The same command accepts a candidate directory
before world selection.

For a natural enemy spawn area, check `housing` in the wall counts.
A wall with `housing=true` usually prevents natural enemy spawns.
For a custom wall with `housing=null`, check the mod's wall definition.

`getTile` returns a copy. `setTile` replaces the whole cell.
Keep the fields you want to preserve. See the [tile field reference](../../../tools/world/README.md#tile-fields).

The following examples use `const tiles = world.wld.worldTiles.tiles`.
Adapt the coordinates and existing layers to the selected area.

Example: use a natural stone wall in a vanilla spawn area.

```js
tiles.setTile(x, y, { ...tiles.getTile(x, y), wallId: 215 });
```

Example: add a new wall from the current mod.

```js
world.modWalls.set(`${x},${y}`, { name: "MyMod/CrystalWall" });
```

Example: fill an empty cell with lava. Use the
[world file values](../../../tools/world/README.md#tile-fields).

```js
tiles.setTile(x, y, {
  ...tiles.getTile(x, y), liquidType: 2, liquidAmount: 255
});
```

To drain the cell, set both liquid fields to zero.

Liquids flow when the game loads the world.
Some tiles, such as cobwebs and platforms, do not contain liquids.
Falling blocks, such as sand, can move without support.

Tell the player if these effects can change the intended result.

## Place furniture and multi-tile objects

For vanilla furniture, find the item in [items.tsv](../../../docs/game-data/items.tsv).
Use `createTile` and `placeStyle` to find its placement data in
[tile-objects.json](../../../docs/game-data/tile-objects.json).

For furniture from the current mod, run `validate_mod` after source changes.

Export placement data when needed.
Texture changes alone do not require a new export or world edit.

```sh
node tools/world/export-objects.ts your_mods/<project>
```

Read `your_mods/<project>/.preview/tile-objects.json`.
Both tables use the same placement format.

Choose the style, direction and supports for the object.
Use `frames[row][column]` directly. It includes the style and direction offsets.

Example: place a Heart Statue above a clear floor at row 250.
Use style 37 from [statues.tsv](../../../docs/game-data/statues.tsv).

```js
import { readFileSync } from "node:fs";

const objects = JSON.parse(readFileSync("docs/game-data/tile-objects.json", "utf8"));
const statue = objects["Terraria/Statues"];
const layout = statue.styles.find(s =>
  s.style === 37 && s.direction === "PlaceLeft"
);
layout.frames.forEach((row, dy) => row.forEach(([frameX, frameY], dx) => {
  const x = 2026 + dx, y = 250 - layout.height + dy;
  tiles.setTile(x, y, { ...tiles.getTile(x, y), blockId: statue.id, frameX, frameY });
}));
```

Example: place a new workbench from the current mod.
Use the exported file beside this script in `.preview/`.
Here `left` is the first column and `floorY` is the floor row.

```js
import { readFileSync } from "node:fs";

const custom = JSON.parse(readFileSync(new URL("./tile-objects.json", import.meta.url), "utf8"));
const name = "MyMod/TrailWorkbench";
const bench = custom[name];
const item = bench.items.find(i => i.name === "MyMod/TrailWorkbenchItem");
const layout = bench.styles.find(s => s.style === item.style);
layout.frames.forEach((row, dy) => row.forEach(([frameX, frameY], dx) => {
  world.modTiles.set(`${left + dx},${floorY - layout.height + dy}`, { name, frameX, frameY });
}));
```

Add any required [instance data](#mod-items-and-custom-entities).

Adapt these examples to the player's request.

- [Vanilla furniture](../../../tools/world/examples/place-furniture.mjs)
- [Mod furniture](../../../tools/world/examples/place-mod-furniture.mjs)

### Furniture records

Check the optional `record` field in `tile-objects.json`.
It identifies additional world data for vanilla furniture.

Use the furniture's top-left coordinates for its record.
Update or remove the associated records when moving or
replacing furniture.

Adapt the following examples to the player's request.
They assume the furniture tiles are already in place.

**Chest**

Chests and dressers use 40 inventory slots.
Use `null` for empty slots.

For example, put 50 torches in a chest.

```js
const items = Array(40).fill(null);
items[0] = { id: 8, stack: 50, prefix: 0 };

world.wld.chests.chests.push({
  position: { x, y },
  name: "Starter supplies",
  items
});
```

**Sign**

Use the player's language for sign text.

```js
world.wld.signs.signs.push({
  position: { x, y },
  text: "Welcome to Ember Castle"
});
```

**TileEntity**

Use `record.type` for the entity type.
Give each instance a distinct ID.

For example, display an Iron Broadsword on a weapon rack.

```js
const entities = world.wld.tileEntities.entities;
let nextId = entities.reduce(
  (next, e) => Math.max(next, e.id + 1), 0
);

entities.push({
  type: objects["Terraria/WeaponsRack2"].record.type,
  id: nextId++,
  position: { x, y },
  item: { id: 4, stack: 1, prefix: 0 }
});
```

Display Pumpkin Pie on a food platter.

```js
entities.push({
  type: objects["Terraria/FoodPlatter"].record.type,
  id: nextId++,
  position: { x, y },
  item: { id: 1787, stack: 1, prefix: 0 }
});
```

Choose display items with `deprecated=false` from
[items.tsv](../../../docs/game-data/items.tsv) or
[foods.tsv](../../../docs/game-data/foods.tsv).

### Mod items and custom entities

Use full mod and content names. Import `tag` from `../../../tools/world/twld.mjs`
to create typed records. Edit existing values directly.

Example: put a new sword from the current mod in an existing vanilla chest.
Here `storage` is the chest's `.twld` record at the same position.
Slot 0 is empty in both files.

```js
storage.items.push(tag(
  { slot: 0, mod: "MyMod", name: "StarBlade" },
  { slot: "short" }
));
```

Keep the vanilla chest or display in `.wld`.
Use [storage and displays](../../../tools/world/examples/store-mod-items.mjs)
to create a missing record or update an occupied slot.

For a custom [tile entity](../tile/SKILL.md#use-a-custom-tile-in-a-preset-world),
match the fields and types in its C# save code.
See [interactive furniture](../../../tools/world/examples/place-interactive-furniture.mjs).

## Mechanisms and wiring

Use vanilla devices when they meet the request.
Check the [device tables](../../../docs/game-data/INDEX.md#mechanisms-and-wiring)
for placement and timing.

Use the mod's code for new devices or custom behavior.
Wire colors connect separate circuits.

Example: a switch controls a 1 Second Timer. The timer drives a
right-facing Spear Trap. The switch is at (2000, 249).
The floor supports the timer at (2004, 249).
The two wire paths are clear. Both colors meet at the timer.

```js
const y = 249;
tiles.setTile(2004, y, { ...tiles.getTile(2004, y), blockId: 144, frameX: 0, frameY: 0 });
tiles.setTile(2008, y, { ...tiles.getTile(2008, y), blockId: 137, frameX: 72, frameY: 72 });
for (let x = 2000; x <= 2008; x++) {
  const tile = tiles.getTile(x, y);
  if (x <= 2004) tile.wireRed = true;
  if (x >= 2004) tile.wireBlue = true;
  tiles.setTile(x, y, tile);
}
```

The timer starts off after loading. It sends a signal every 60 ticks.
The trap has a 90-tick cooldown. It can fire every 120 ticks in this circuit.

Example — change the timer to a 1/2 Second Timer.
Use the frame and interval from `mechanisms.tsv`.

```js
tiles.setTile(2004, y, {
  ...tiles.getTile(2004, y),
  blockId: 144,
  frameX: 54,
  frameY: 0
});
```

The timer now sends a signal every 30 ticks.
The connected device can have its own cooldown.

Example: connect the end of a blue wire to a new crystal altar.
Here `x, y` identify a cell of the altar in `world.modTiles`.

```js
tiles.setTile(x, y, { ...tiles.getTile(x, y), wireBlue: true });
```

The wire is in `.wld`. The altar is in `.twld`.
Define its response in [ModTile.HitWire](../tile/SKILL.md#handle-placement-interaction-and-removal).
For saved energy, see [interactive furniture](../../../tools/world/examples/place-interactive-furniture.mjs).

For pumps, connect both devices to the same wire.
Support both columns of the outlet near the top of the tank.
Platforms let the liquid pass. A full outlet cannot receive more liquid.

For a new feature such as automatic chest collection,
implement the behavior in the mod. In this build, wiring a vanilla
chest alone does not collect drops.

### Minecart tracks

Use [tracks.tsv](../../../docs/game-data/tracks.tsv) for route IDs.
Match the connections to the neighboring tracks.

Example: place a straight track with a right-facing booster and
a pressure track. Connect the red wire to the intended device.

```js
[2, 30, 21, 1, 3].forEach((frameX, i) => {
  const x = 2044 + i, y = 249;
  const tile = tiles.getTile(x, y);
  if (frameX === 21) tile.wireRed = true;
  tiles.setTile(x, y, { ...tile, blockId: 314, frameX, frameY: -1 });
});
```

Example: connect an existing horizontal route to an uphill branch
that starts at the same tile.

```js
tiles.setTile(x, y, {
  ...tiles.getTile(x, y), blockId: 314, frameX: 1, frameY: 6, wireRed: true
});
```

A signal exchanges these two routes.

## Save and verify

For questions, read the world without saving.
For edits, call `await save(world)`. This validates the working pair in tModLoader
and keeps the original world intact.
You can continue editing and save the same world object again.

Check the saved result against the player's request.
A successful load alone does not establish that the design works.
When all requested project changes are ready, run `validate_mod` to package them.

## Example

Run the script from the workspace root with the manifest path and tile coordinates.

```js
import { open, save } from "../../../tools/world/edit.mjs";

const [manifest, x, y] = process.argv.slice(2);
const world = await open(manifest);
const tiles = world.wld.worldTiles.tiles;
const tile = tiles.getTile(Number(x), Number(y));

if (tile.blockId === 0) {
  tiles.setTile(Number(x), Number(y), { ...tile, blockId: 1 });
  await save(world);
}
```

## Deliver the world

Always include the World Editor link in your final reply after editing
a world. Use the actual workspace-relative manifest path. Translate
the label into the player's language.

```markdown
[Open in World Editor](your_mods/star/worlds/3c73a2c1-2b3e-4150-b26c-b91ef4931a96/project.world.json)
```

If the World Editor is already open, tell the player to refresh it.

### Example: a finished castle

Review the lighting in the finished preview.
Adjust the light sources if important areas are too dark.

`view_world`

```json
{
  "world": "your_mods/star/worlds/<id>/project.world.json",
  "mode": "texture",
  "fullBright": false,
  "x": 3292,
  "y": 365,
  "width": 192,
  "height": 88,
  "out": "your_mods/star/.preview/castle_v1.png"
}
```

Include the finished preview in the [Mod Page](../mod-page/SKILL.md#finished-mod-summary).

```html
<figure>
  <img src="data:image/png;base64,..." alt="Castle">
  <figcaption>Castle entrance — offline texture preview</figcaption>
</figure>
```
