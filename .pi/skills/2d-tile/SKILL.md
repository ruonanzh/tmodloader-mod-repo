---
name: 2d-tile
description: Create furniture artwork, design multiple states and replace Terraria tile or furniture sprites.
---

# Terraria tiles and furniture

Follow [2D art](../2d-art/SKILL.md) for approval, integration and validation.
See [tiles](../tile/SKILL.md) for placement and interaction.

## Find a reference

Check the placing item, tile registration, direction, anchor and style.

Use [tile object data](../../../docs/game-data/tile-objects.json)
to find a similar footprint and frame layout.

For new furniture, prefer a vanilla sprite with a similar
viewing angle and silhouette.

Use the inventory icon or one complete furniture sprite.
The material and colors can differ from the requested design.

If no suitable reference is available, generate from the prompt.

## Replace existing artwork

Use [sheet mapping](../2d-sheet/SKILL.md) to assemble and check changes.
Keep other styles and gaps unchanged.
Verify the layout against the PNG and draw calls.

Tiles_59 has 16 columns and 15 rows.
The stride is 18 by 18 and each sample is 16 by 16.

For the first pair of chairs in Tiles_15, use the 36 by 40 region at the origin.
The row heights are 16 and 18.

## Furniture art generation

Use AI generation only when the player explicitly requests it.

Set `tileSize` to the furniture footprint in world tiles.
Describe the complete piece of furniture as one object.
Use `states` for distinct appearances.

For small furniture, keep the silhouette simple and use a few large details.

Adapt these examples to the player's request.

### Static furniture

Example: a crystal workbench with a vanilla reference.

```json
{
  "action": "generate",
  "type": "furniture",
  "reference": "<workbench_item_png>",
  "tileSize": [2, 1],
  "prompt": "A wooden workbench with blue crystals and silver tools. Side view.",
  "out": "your_mods/crystal/.preview/workbench_v1.png"
}
```

### Switchable furniture

Example: a lamp based on the player's design.

```json
{
  "action": "generate",
  "type": "furniture",
  "playerRef": "<player_image>",
  "tileSize": [2, 4],
  "prompt": "A tall brass floor lamp with a blue glass shade.",
  "states": [
    "Lamp off",
    "Lamp on with a warm yellow light"
  ],
  "out": "your_mods/home/.preview/lamp_v1.png"
}
```

### Combined states

Example: a television and a storage cabinet.

```json
{
  "action": "generate",
  "type": "furniture",
  "tileSize": [5, 4],
  "prompt": "A widescreen black television on a walnut cabinet with brass knobs and two doors. Front view.",
  "states": [
    "TV off, cabinet closed",
    "TV on, cabinet closed",
    "TV off, cabinet open",
    "TV on, cabinet open"
  ],
  "out": "your_mods/home/.preview/tv_v1.png"
}
```

## Adjust individual states

Switch between states in the Art Card.
If a fixed part moves, reuse that part from one state.

Example: keep the cabinet and replace only the screen.
Use complete sprites without tile gaps.
Adapt the rectangle to the artwork.

```js
import { cut } from "./.pi/lib/battle-art.ts";
import { paste } from "./.pi/lib/static-pose-tool.ts";

const screen = [18, 6, 44, 22];
const result = {
  ...off,
  rgba: Buffer.from(off.rgba)
};

paste(result, screen, cut(on, screen));
```

See [sprite sheets](../2d-sheet/SKILL.md) for PNG helpers and assembly.

Example: create a new card after editing the tile sheet.

```json
{
  "action": "preview",
  "type": "furniture",
  "source": "your_mods/home/.preview/tv_v2.png",
  "tileSize": [5, 4],
  "states": [
    "TV off, cabinet closed",
    "TV on, cabinet closed",
    "TV off, cabinet open",
    "TV on, cabinet open"
  ]
}
```

## Use the artwork in game

Use the Item PNG for the placing item and the Tile PNG for the furniture.

Match TileObjectData to the returned footprint and frame layout.
Select the appropriate state in the tile drawing code.

For opposite directions, mirror the complete sprite before splitting it into cells.

Check placement, interaction, world reload and recovered items.
For replacements, check the neighboring styles.

## Deliver the design card

Check the inventory icon and each furniture state against the player's request.

Share the returned Art Card and PNG links with the player.

```md
[Art Card](your_mods/home/.preview/tv_v1.modpage.html)

[Tile PNG](your_mods/home/.preview/tv_v1.png)

[Item PNG](your_mods/home/.preview/tv_v1.item.png)
```
