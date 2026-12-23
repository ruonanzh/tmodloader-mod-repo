---
name: world-edit
description: Inspect or edit an existing Terraria world with JavaScript. Use for World Editor selections, terrain analysis, building, landscaping and changes to a selected world.
---

# World editing

For a new world or a seed search, follow [world generation](../world-generation/SKILL.md).

## View the world

Use `view_world` to inspect the working world without starting the game.

### Map

View the whole world to find terrain and plan the layout.

```json
{
  "world": "your_mods/star/worlds/<id>/project.world.json"
}
```

Inspect a region around a selected location.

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

Inspect buildings, furniture, decorations and Mod content
with game textures.

View the spawn area.

```json
{
  "world": "your_mods/star/worlds/<id>/project.world.json",
  "mode": "texture"
}
```

Check the appearance of a castle.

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

Inspect furniture in a dark room at full brightness.

```json
{
  "world": "your_mods/star/worlds/<id>/project.world.json",
  "mode": "texture",
  "fullBright": true,
  "x": 2100,
  "y": 200,
  "width": 40,
  "height": 24,
  "out": "your_mods/star/.preview/bedroom_v1.png"
}
```

Use the previews to review the design and adjust it when needed.

Texture previews use static sprites and approximate lighting.
Describe them as offline previews when sharing them with the player.

## Open the world

Keep your JavaScript in the bound project's `.preview/` directory.
Pass the selected world's manifest path to `open`. If several worlds match the request, ask which one to edit.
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
An absent `blockId` means air. `blockId: 0` means Dirt.

`getTile` returns a copy. `setTile` replaces the whole cell.
Keep the fields you want to preserve. See the [tile field reference](../../../tools/world/README.md#tile-fields).

Liquids flow when the game loads the world.
Some tiles, such as cobwebs and platforms, do not contain liquids.
Falling blocks, such as sand, can move without support.

Tell the player if these effects can change the intended result.

## Place furniture and multi-tile objects

For vanilla furniture, find the item in [items.tsv](../../../docs/game-data/items.tsv).
Use `createTile` and `placeStyle` to find its placement data in
[tile-objects.json](../../../docs/game-data/tile-objects.json).

For furniture from the current mod, run `validate_mod` after source changes.
Export its placement data from the workspace root.

```sh
node tools/world/export-objects.ts your_mods/<project>
```

Read `your_mods/<project>/.preview/tile-objects.json`.
Both tables use the same placement format.

Choose the style and direction that match the design.
Use `frames[row][column]` for each cell.
Check the dimensions and supports when planning the layout.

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

For a new inventory entry, use
`tag({ slot: 0, mod: "MyMod", name: "StarBlade" }, { slot: "short" })`.
Keep the container or display in `.wld`. Store the mod item in `.twld`
at the same position. See [storage and displays](../../../tools/world/examples/store-mod-items.mjs).

For a custom [tile entity](../tile/SKILL.md#use-a-custom-tile-in-a-preset-world),
match the fields and types in its C# save code.
See [interactive furniture](../../../tools/world/examples/place-interactive-furniture.mjs).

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

```json
{
  "world": "your_mods/star/worlds/<id>/project.world.json",
  "mode": "texture",
  "x": 2100,
  "y": 200,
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
