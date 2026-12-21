---
name: world-edit
description: Inspect or edit an existing Terraria world with JavaScript. Use for World Editor selections, terrain analysis, building, landscaping and changes to a selected world.
---

# World editing

For a new world or a seed search, follow [world generation](../world-generation/SKILL.md).

## Open the world

Keep your JavaScript in the bound project's `.preview/` directory.
Call `open` with the project's `world/project.world.json` path.
If the player sends a World Editor selection, use the supplied manifest and rectangle.

`world.wld` contains the vanilla world. `world.twld` contains tModLoader data.
A modded tile or item can look empty in `.wld` alone.
See the [world data guide](../../../tools/world/README.md#apply-persistent-edits-from-a-script)
and the [game tables](../../../docs/game-data/INDEX.md).

## Inspect or edit

Write your own JavaScript to analyze or change the world.
Coordinates start at zero and increase right and down.
An absent `blockId` means air. `blockId: 0` means Dirt.

`getTile` returns a copy. `setTile` replaces the whole cell.
Keep the fields you want to preserve.
When changing a multi-tile object, keep its tiles and associated records consistent.

## Save and verify

For questions, read the world without saving.
For edits, call `await save(world)`. This validates the working pair in tModLoader
and keeps the original world intact.

Check the saved result against the player's request.
A successful load alone does not establish that the design works.
Link the workspace-relative world manifest and tell the player to refresh
the World Editor if it is already open.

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
