---
name: 2d-tile
description: Recolor, generate and preview terrain blocks, grass and background walls. Reuse or recolor plant and tree textures.
---

# Terraria terrain and walls

Follow [2D art](../2d-art/SKILL.md) for approval, integration and validation.
See [tiles](../tile/SKILL.md) for terrain framing and [furniture](../2d-furniture/SKILL.md) for furniture sprites.

## Find a reference

Grass and wall generation use built-in references.

For terrain blocks, see [terrain block generation](#terrain-block-generation).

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

## Recolor blocks

Use `process_2d_asset` to recolor an existing tile sheet offline.
Choose colors from the source PNG.

Adapt these examples to the player's request.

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

## Deliver the design card

Check the inventory icon and the sprite in the world after placement.
For blocks and grass, check edges, corners, repeated textures and dirt transitions.
For walls, check the repeated pattern, corners and window openings.

Use the preview PNG in chat and on the Mod Page.
Share the Block, Grass or Wall Art Card with the finished Tile PNG or Wall PNG.
If the inventory icon has a separate Item Art Card, share both cards with their matching PNGs.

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

## Use the artwork in game

Use the Item PNG for the placing item and the Tile PNG for the block or grass.

Use the Wall PNG for the [background wall](../tile/SKILL.md#background-walls) and the Item PNG for the placing item.

For generated blocks and grass, follow [continuous terrain textures](../tile/SKILL.md#continuous-terrain-textures).

Check placement, interaction, world reload and recovered items.
For replacements, check the neighboring styles.
