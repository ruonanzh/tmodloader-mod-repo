---
name: world-edit
description: Inspect or edit an existing Terraria world with JavaScript. Use for World Editor selections, terrain analysis, building, landscaping and changes to a selected world.
---

# World editing

## Open the world

Use the selected world in the bound project.

If the player sends a World Editor selection, use the supplied
world manifest and tile coordinates.

For a new world or a seed search, follow
[world generation](../world-generation/SKILL.md).

## Inspect the world

Use the [JavaScript world reader](../../../tools/world/README.md#inspect-a-selection)
to answer questions about the world.

Write your own scripts to search, measure and analyze terrain.
Keep scripts in the project's `.preview/` directory.

Coordinates start at zero and increase right and down.
An absent `blockId` means an empty foreground.
`blockId: 0` means Dirt.

Use the [game tables](../../../docs/game-data/INDEX.md)
to identify tiles, walls and items.

The reader covers vanilla world data. Verify modded details
with the matching runtime when needed.

## Edit the world

Use the [JavaScript world editing API](../../../tools/world/README.md#apply-persistent-edits-from-a-script).

Write your own JavaScript to implement the player's request.
Choose the algorithms, materials and layout that suit the world
and the requested design.

Use the selection as the editing area when the player specifies one.
Preserve surrounding terrain and structures unless the request
requires changing them.

Use `world.canEdit(x, y, layer)` to identify protected cells.
Use `world.getTile(x, y)` to read the current draft.

If the request depends on a capability the editing API does not
support, explain the limitation.

## Save and verify

Call `await world.save()` to apply the changes to the working world.
The native writer saves both world files and reloads them for verification.

Check the saved result against the player's request.
Reopen the world when you need to verify specific locations,
measurements or structures.

Keep the original world intact.
Game installation is a separate task.

Link the world manifest using its workspace-relative path.
Tell the player to refresh the World Editor to see the changes
if the map is already open.

## Examples

Read a tile.

```js
import { loadWorld } from "../../../tools/world/world.mjs";

const world = await loadWorld(
  "your_mods/my_world/world/working/world.wld"
);

console.log(world.getTile(1200, 350));
```

Edit a region.

```js
import { openWorld } from "../../../tools/world/edit.mjs";

const world = await openWorld(
  "your_mods/my_world/world/project.world.json"
);

for (let x = 1200; x < 1220; x++) {
  for (let y = 350; y < 360; y++) {
    const tile = world.getTile(x, y);

    if (tile.blockId === world.tileIds.Dirt &&
        world.canEdit(x, y, "tile")) {
      world.setTile(x, y, {
        blockId: world.tileIds.Stone
      });
    }
  }
}

console.log(await world.save());
```

Adapt the examples to the selected project and the player's request.
