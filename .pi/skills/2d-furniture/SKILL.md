---
name: 2d-furniture
description: Recolor, generate and preview furniture sprites, including paintings, doors, lamps and furniture with multiple states.
---

# Terraria furniture

Follow [2D art](../2d-art/SKILL.md) for approval, integration and validation.
See [tiles](../tile/SKILL.md) for placement and interaction.

## Find a reference

For existing furniture, find its tile sheet and the style the player wants to change.
For new furniture, prefer a vanilla sprite with a similar viewing angle and silhouette.

Use the [placing item](../../../docs/game-data/INDEX.md#reading-furniture-placement-data) to find the tile and style.
Check the direction, anchors and frame layout in [tile object data](../../../docs/game-data/tile-objects.json).
For the placing item, see [inventory icons](../2d-icon/SKILL.md#inventory-icons).

## Recolor existing furniture

Use `process_2d_asset` with colors from the source PNG. Keep other styles and gaps unchanged.

For the first pair of chairs in Tiles_15, use the 36 by 40 region at the origin.
The row heights are 16 and 18.

Example: recolor the wooden chair to blue.
Crop the first pair of chair sprites, including both directions.

`process_2d_asset`

```json
{
  "action": "recolor",
  "type": "furniture",
  "source": "<Tiles_15_png>",
  "crop": [0, 0, 36, 40],
  "mode": "hue",
  "targetColor": "#397AD8",
  "out": "your_mods/home/.preview/chair_v1.png"
}
```

For a replacement, use a mask on the full sheet or put the edited region back into the original sheet.
Verify the layout against the PNG and draw calls. See [static images](../2d-static/SKILL.md) for more examples.

## Preview furniture

Use the tile sheet as `source`. The tool assembles the furniture before the ground comparison.

Choose the layout that the sprite uses.

| Sprite layout | Preview parameter |
|---|---|
| A vanilla furniture style | `itemId` |
| A new tile that copies a vanilla layout | `layoutKey` |
| A generated or custom grid with 16 × 16 pixel cells and 2-pixel gaps | `tileSize` |

### Vanilla furniture

Example: preview a recolored Wooden Chair. Its ItemID is 34. Its TileID is 15.

`preview_2d_asset`

```json
{
  "type": "furniture",
  "source": "your_mods/home/.preview/chair_v1.png",
  "itemId": 34,
  "onGround": true
}
```

Use the directions listed in `tile-objects.json`.
Keep both directions in the source sheet.

Example: inspect the right-facing Wooden Chair.

`preview_2d_asset`

```json
{
  "type": "furniture",
  "source": "your_mods/home/.preview/chair_v1.png",
  "itemId": 34,
  "direction": "PlaceRight",
  "onGround": true
}
```

Example: select the Crystal Work Bench in a complete sheet.

`preview_2d_asset`

```json
{
  "type": "furniture",
  "source": "<recolored_Tiles_18_png>",
  "itemId": 3909,
  "onGround": true
}
```

### New furniture with a vanilla layout

Check the tile's `TileObjectData` and the sprite sheet.

Example: a new crystal workbench uses the Work Benches layout.

```csharp
TileObjectData.newTile.CopyFrom(
    TileObjectData.GetTileData(TileID.WorkBenches, 0)
);
```

`preview_2d_asset`

```json
{
  "type": "furniture",
  "source": "your_mods/atlas/src/Atlas/Content/Tiles/CrystalWorkbench.png",
  "layoutKey": "Images/Tiles_18",
  "onGround": true
}
```

Example: a new crystal altar uses the Demon Altar layout.

```csharp
TileObjectData.newTile.CopyFrom(
    TileObjectData.GetTileData(TileID.DemonAltar, 0)
);
```

`preview_2d_asset`

```json
{
  "type": "furniture",
  "source": "your_mods/atlas/src/Atlas/Content/Tiles/CrystalAltar.png",
  "layoutKey": "Images/Tiles_26",
  "onGround": true
}
```

### Generated and custom furniture

Example: preview a generated workbench with a 2 × 1 footprint.

`preview_2d_asset`

```json
{
  "type": "furniture",
  "source": "your_mods/crystal/.preview/workbench_v1.png",
  "tileSize": [2, 1],
  "onGround": true
}
```

For multiple states, use the same `tileSize` and `states` as in the generated sheet.

Example: preview a custom wall painting.

`preview_2d_asset`

```json
{"type":"furniture","source":"your_mods/palace/.preview/portrait.png","tileSize":[5,3]}
```

## Deliver the design card

Check each requested state and direction. Compare any new icon with the sprite in the world after placement.
Use the preview PNG in chat and on the Mod Page.
Link the Furniture Art Card and the finished Tile PNG in the same reply.
If the inventory icon has a separate Item Art Card, share both cards with their matching PNGs.

```md
![TV cabinet](your_mods/home/.preview/tv_v1.preview.png)

[Furniture Art Card](your_mods/home/.preview/tv_v1.modpage.html)

[Tile PNG](your_mods/home/.preview/tv_v1.png)

[Item PNG](your_mods/home/.preview/tv_v1.item.png)
```

Example: a crystal altar with a separate inventory icon.

```md
![Crystal altar](your_mods/atlas/.preview/CrystalAltar_v4.preview.png)

[Furniture Art Card](your_mods/atlas/.preview/CrystalAltar_v4.modpage.html)
[Tile PNG](your_mods/atlas/.preview/art/CrystalAltar_v4.png)

[Item Art Card](your_mods/atlas/.preview/CrystalAltarItem_v5.modpage.html)
[Item PNG](your_mods/atlas/.preview/art/CrystalAltarItem_v5.png)
```

## Use the artwork in game

For new furniture, use the Tile PNG for the furniture and the Item PNG for the placing item.
Match `TileObjectData` to the footprint and frame layout.
Select the appropriate state in the tile drawing code.
To mirror a sprite, flip the complete sprite before you split it into cells.

Check placement, interaction, world reload and recovered items.
For replacements, check the neighboring styles.

## Furniture art generation

Use AI generation only when the player explicitly requests it.
Use the vanilla inventory icon or one complete furniture sprite as a reference.
The material and colors can differ from the requested design.
If there is no suitable reference, generate from the prompt.

Set `tileSize` to the furniture footprint in world tiles.
Describe the complete piece of furniture as one object.
Use `states` for distinct appearances.

For small furniture, keep the silhouette simple and use a few large details.

Adapt these examples to the player's request.

### Static furniture

Example: a crystal workbench with a vanilla reference.

`generate_2d_asset`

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

`generate_2d_asset`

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

`generate_2d_asset`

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

### States with different footprints

When states occupy different numbers of tiles, generate the views
together. Split the raw PNG and finish each view at its own tile size.

Example: a dark wooden door with blue crystal trim.

A closed Terraria door shows its narrow edge and occupies 1 × 3 tiles.
An open door shows its front and occupies 2 × 3 tiles.

`generate_2d_asset`

```json
{
  "action": "generate",
  "type": "furniture",
  "tileSize": [2, 3],
  "prompt": "Two orthographic views of ONE dark walnut door slab edged with bright sapphire blue crystal. Chunky Terraria pixel art, simple bold shapes, cyan highlights. A single brass knob halfway up. No frame, no wall, no floor, no cast shadow. Both views stand upright at exactly the same height and baseline. Only the viewing angle changes.",
  "states": [
    "Closed door in a side-scrolling world: exact edge-on profile. Show ONLY the very thin vertical blue-edged wooden strip with a brass knob sticking out on each side. Width one eighth of height. No front face visible.",
    "Open door in a side-scrolling world: full flat front elevation of the same rectangular wooden slab, two thirds as wide as tall. Bright blue crystalline trim all around, a large blue diamond inset in upper half, dark timber panels. Brass knob at the RIGHT edge. No perspective."
  ],
  "out": "your_mods/lab/.preview/Sapphire.png"
}
```

Split the returned raw PNG into two equal columns.
Use the [PNG helpers](../2d-sheet/SKILL.md).

```js
import { cut } from "./.pi/lib/battle-art.ts";

const w = Math.floor(raw.width / 2);
const closed = cut(raw, [0, 0, w, raw.height]);
const open = cut(raw, [w, 0, w, raw.height]);
```

Save each view as a PNG. Finish both views offline.

`generate_2d_asset`

```json
{
  "action": "finish",
  "type": "furniture",
  "source": "<closed_raw_png>",
  "tileSize": [1, 3],
  "out": "your_mods/lab/.preview/Shut.png"
}
```

`generate_2d_asset`

```json
{
  "action": "finish",
  "type": "furniture",
  "source": "<open_raw_png>",
  "tileSize": [2, 3],
  "out": "your_mods/lab/.preview/Swing.png"
}
```

For the vanilla door layout, repeat the closed sprite in three
columns. Mirror the open sprite for the opposite direction.
Use the open door icon for the placing item.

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

Example: preview the edited TV cabinet. Use the same tile size and states as in the generated sheet.

`preview_2d_asset`

```json
{
  "type": "furniture",
  "source": "your_mods/home/.preview/tv_v2.png",
  "onGround": true,
  "tileSize": [5, 4],
  "states": [
    "TV off, cabinet closed",
    "TV on, cabinet closed",
    "TV off, cabinet open",
    "TV on, cabinet open"
  ]
}
```

The comparison shows the first state. Switch states in the Art Card.
