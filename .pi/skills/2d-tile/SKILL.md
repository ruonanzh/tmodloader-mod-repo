---
name: 2d-tile
description: Create terrain block textures, background walls and furniture artwork. Design multiple furniture states or replace Terraria tile sprites.
---

# Terraria tiles and furniture

Follow [2D art](../2d-art/SKILL.md) for approval, integration and validation.
See [tiles](../tile/SKILL.md) for placement and interaction.

## Find a reference

Grass and wall generation use built-in references.

For terrain blocks, see [terrain block generation](#terrain-block-generation).

For furniture, check the placing item, tile registration, direction, anchor and style.

Use [tile object data](../../../docs/game-data/tile-objects.json)
to find a similar footprint and frame layout.

For new furniture, prefer a vanilla sprite with a similar
viewing angle and silhouette.

Use the inventory icon or one complete furniture sprite.
For the placing item, see [inventory icons](../2d-icon/SKILL.md#inventory-icons).
The material and colors can differ from the requested design.

For furniture without a suitable reference, generate from the prompt.

## Choose a terrain layout

For a new block, grass surface or wall, choose a vanilla
texture with the connection pattern you need.
Keep its layout when recoloring or drawing a new sheet.
Use its resource key as `layoutKey` for the preview.

For generated terrain, keep the generated layout.
See [terrain framing](../tile/SKILL.md#terrain-framing)
for the matching C# settings.

## Replace existing artwork

Use [sheet mapping](../2d-sheet/SKILL.md) to assemble and check changes.
Keep other styles and gaps unchanged.
Verify the layout against the PNG and draw calls.

Tiles_59 has 16 columns and 15 rows.
The stride is 18 by 18 and each sample is 16 by 16.

For the first pair of chairs in Tiles_15, use the 36 by 40 region at the origin.
The row heights are 16 and 18.

## Recolor blocks and furniture

Use `process_2d_asset` to recolor an existing tile sheet offline.
Choose colors from the source PNG.

Adapt these examples to the player's request.

### Terrain blocks

Example: change Gold Ore to green malachite.
Replace the ore colors and keep the dirt transition colors unchanged.

`process_2d_asset`

```json
{
  "action": "recolor",
  "type": "block",
  "source": "<Tiles_8_png>",
  "mode": "map",
  "map": {
    "#7A5C0A": "#164C37",
    "#947E18": "#237555",
    "#B9A417": "#36A875",
    "#B69531": "#48B889",
    "#E7D541": "#79DCA3",
    "#E9CF89": "#A2E9C1",
    "#FFF9B7": "#D8FFE8"
  },
  "out": "your_mods/malachite/.preview/ore_v1.png"
}
```

Example — preview the recolored ore with the Gold Ore layout.

`preview_2d_asset`

```json
{
  "type": "block",
  "source": "your_mods/malachite/.preview/ore_v1.png",
  "layoutKey": "Images/Tiles_8"
}
```

Example — recolor a Crystal Block and keep its eight-way connections.

`find_game_asset`

```json
{"action":"extract","key":"Images/Tiles_385"}
```

`process_2d_asset`

```json
{
  "action": "recolor",
  "type": "block",
  "source": "<Tiles_385_png>",
  "mode": "hue",
  "targetColor": "#36C9EC",
  "out": "your_mods/frost/.preview/crystal_v1.png"
}
```

`preview_2d_asset`

```json
{
  "type": "block",
  "source": "your_mods/frost/.preview/crystal_v1.png",
  "layoutKey": "Images/Tiles_385"
}
```

### Furniture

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

### Preview furniture

Use the tile sheet as `source`. The tool assembles the furniture before the ground comparison.

Choose the layout that the sprite uses.

| Sprite layout | Preview parameter |
|---|---|
| A vanilla furniture style | `itemId` |
| A new tile that copies a vanilla layout | `layoutKey` |
| A generated or custom grid with 16 × 16 pixel cells and 2-pixel gaps | `tileSize` |

#### Vanilla furniture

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

#### New furniture with a vanilla layout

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

#### Generated and custom furniture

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

For a replacement, use a mask to recolor selected pixels
or put the edited region back into the original sheet.

See [static images](../2d-static/SKILL.md) for other recolor examples.

## Terrain block generation

Use AI generation only when the player explicitly requests it.

For `block`, find a vanilla block with a similar material structure in [tiles.tsv](../../../docs/game-data/tiles.tsv).
Use its TileID to extract the complete tile sheet with `find_game_asset`.

Example: Stone Block has TileID 1.

`find_game_asset`

```json
{
  "action": "extract",
  "source": "vanilla",
  "key": "Images/Tiles_1"
}
```

Use the returned `item.png` path as the reference for a 288 × 270 tile sheet.
For other special layouts, check the original drawing code.

Example: extract several ore tile sheets together.

`find_game_asset`

```json
{
  "action": "batch",
  "source": "vanilla",
  "keys": [
    "Images/Tiles_6",
    "Images/Tiles_7",
    "Images/Tiles_8"
  ]
}
```

Describe the material and its surface details.
Adapt these examples to the player's request.

### Ore

Example: blue crystal ore with Gold Ore as the reference.

`generate_2d_asset`

```json
{
  "action": "generate",
  "type": "block",
  "reference": "<Tiles_8_png>",
  "prompt": "Blue crystal ore: many small angular sapphire clusters embedded in cool dark slate rock. Bright cyan, white and deep blue facets. Distribute the crystals evenly through the stone.",
  "out": "your_mods/crystal/.preview/ore_v1.png"
}
```

### Natural stone

Example: volcanic rock with Stone Block as the reference.

`generate_2d_asset`

```json
{
  "action": "generate",
  "type": "block",
  "reference": "<Tiles_1_png>",
  "prompt": "Volcanic rock: dark charcoal basalt with a branching network of narrow vivid orange and golden lava cracks between small rocky plates. No flames or glow outside the cracks.",
  "out": "your_mods/volcano/.preview/lava_v1.png"
}
```

### Bricks

Example: white marble bricks with Gray Brick as the reference.

`generate_2d_asset`

```json
{
  "action": "generate",
  "type": "block",
  "reference": "<Tiles_38_png>",
  "prompt": "White marble bricks. Pale ivory blocks with subtle silver veins and medium grey mortar. Match the exact staggered brick courses of image 1. Keep every mortar line straight and parallel.",
  "out": "your_mods/marble/.preview/brick_v1.png"
}
```

### Grass and terrain surfaces

Use `grass` for terrain surfaces that follow Terraria's grass framing rules,
such as cherry blossoms, volcanic crust or crystal-covered dirt.

Example: cherry blossom grass on dirt.

`generate_2d_asset`

```json
{
  "action": "generate",
  "type": "grass",
  "prompt": "Soft pink cherry blossom grass with small white petals. Draw clusters of pink and white flowers with dark rose centers and a deep plum pixel outline.",
  "out": "your_mods/cherry/.preview/grass_v1.png"
}
```

See [grass on dirt](../tile/SKILL.md#grass-on-dirt) for the tile settings.

Example — change the color of Corrupt Grass.

`process_2d_asset`

```json
{
  "action": "recolor",
  "type": "grass",
  "source": "<Tiles_23_png>",
  "mode": "hue",
  "targetColor": "#DE75AE",
  "out": "your_mods/rose/.preview/grass_v1.png"
}
```

`preview_2d_asset`

```json
{
  "type": "grass",
  "source": "your_mods/rose/.preview/grass_v1.png",
  "layoutKey": "Images/Tiles_23"
}
```

Use a mask or a color map to preserve the base material
when changing only the surface.

### Preview generated terrain

Keep the generated layout when editing the PNG.
Use `preview_2d_asset` without `layoutKey`.

Example: an edited crystal ore block.

`preview_2d_asset`

```json
{
  "type": "block",
  "source": "your_mods/crystal/.preview/ore_v2.png"
}
```

Example: an edited cherry blossom grass surface.

`preview_2d_asset`

```json
{
  "type": "grass",
  "source": "your_mods/cherry/.preview/grass_v2.png"
}
```

## Plants and trees

Use existing sprites or recolor them with `process_2d_asset`.
For a replacement, keep the original frame layout. For a new plant, extract just the style you need.

Example: preview a flower sheet, mushrooms and flowering vines with `find_game_asset`.

`find_game_asset`

```json
{"action":"preview","source":"vanilla","keys":["Images/Tiles_3","Images/Tiles_71","Images/Tiles_382"]}
```

Example: recolor a single flower from the extracted `Tiles_3` sheet.

`process_2d_asset`

```json
{"action":"recolor","type":"image","source":"<Tiles_3_png>","crop":[378,0,16,20],"mode":"hue","targetColor":"#AC68F5","out":"your_mods/grove/.preview/bloom_v1.png"}
```

Example: extract the three forest tree textures.

`find_game_asset`

```json
{"action":"batch","source":"vanilla","keys":["Images/Tiles_5","Images/Tree_Branches_0","Images/Tree_Tops_0"]}
```

Use the first 176 × 264 page of `Tiles_5` for the forest trunk.
Keep all three canopy frames and both columns of branches.

Example: recolor the canopy. For leaves only, add a mask.

`process_2d_asset`

```json
{"action":"recolor","type":"image","source":"<Tree_Tops_0_png>","mode":"hue","targetColor":"#AC68F5","out":"your_mods/grove/.preview/tops_v1.png"}
```

See [plants](../plant/SKILL.md) and [trees](../tree/SKILL.md) for game behavior.

## Background walls

Use `wall` for a background wall. For AI generation, describe one repeat unit.

Example: generate a crystal wall.

`generate_2d_asset`

```json
{"action":"generate","type":"wall","prompt":"Dark sapphire crystal with a branching cyan vein.","out":"your_mods/crystal/.preview/wall_v1.png"}
```

Example: recolor a [Gray Brick Wall](../../../docs/game-data/walls.tsv) offline.

`process_2d_asset`

```json
{"action":"recolor","type":"wall","source":"<Wall_5_png>","mode":"gradient","gradient":["#10091C","#8855CC","#F1DCFF"],"out":"your_mods/crystal/.preview/brick_v1.png"}
```

Example — preview the recolored Gray Brick Wall.

`preview_2d_asset`

```json
{"type":"wall","source":"your_mods/crystal/.preview/brick_v1.png","layoutKey":"Images/Wall_5"}
```

Example — preview a new wall with the Smooth Marble Wall layout.

`preview_2d_asset`

```json
{"type":"wall","source":"your_mods/marble/.preview/wall_v1.png","layoutKey":"Images/Wall_179"}
```

Example — preview an edited AI-generated wall.

`preview_2d_asset`

```json
{"type":"wall","source":"your_mods/crystal/.preview/wall_v1.png"}
```

## Furniture art generation

Use AI generation only when the player explicitly requests it.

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

Generate both views with `generate_2d_asset`.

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

See [tiles](../tile/SKILL.md) for placement and interaction.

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

Example: preview a custom wall painting.

`preview_2d_asset`

```json
{"type":"furniture","source":"your_mods/palace/.preview/portrait.png","tileSize":[5,3]}
```

## Use the artwork in game

Use the Item PNG for the placing item and the Tile PNG for the block, grass or furniture.

Use the Wall PNG for the [background wall](../tile/SKILL.md#background-walls) and the Item PNG for the placing item.

For generated blocks and grass, follow [continuous terrain textures](../tile/SKILL.md#continuous-terrain-textures).

For furniture, match TileObjectData to the returned footprint and frame layout.
Select the appropriate state in the tile drawing code.

For opposite directions, mirror the complete sprite before splitting it into cells.

Check placement, interaction, world reload and recovered items.
For replacements, check the neighboring styles.

## Deliver the design card

Check the inventory icon and placed artwork against the player's request.

For blocks and grass, check edges, corners, repeated textures and dirt transitions.
For walls, check the repeated pattern, corners and window openings.
For furniture, check each state.

Use the preview PNG in chat and on the Mod Page.
Use the tile or wall sheet and the inventory icon in the mod.

Share the Furniture, Block, Grass or Wall Art Card
with the finished tile or wall PNG.

If the inventory icon has a separate Item Art Card,
share both cards with their matching PNGs.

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
