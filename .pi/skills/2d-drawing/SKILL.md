---
name: 2d-drawing
description: Draw and edit Terraria sprites with local scripts. Match the vanilla pixel grid, silhouette, shading and outlines.
---

# Draw Terraria sprites with a script

Follow [Terraria pixel art](../2d-art/SKILL.md) for reference
selection, approval and delivery.

## Before drawing

Drawing artwork with a script is a last resort.

First, look for a suitable vanilla texture with
`find_game_asset`. Prefer recoloring it with
`process_2d_asset`.

A similar shape and purpose can be sufficient,
even when the original colors and theme are different.

See [recoloring](../2d-static/SKILL.md#recolor-an-image).

Continue with scripted drawing only when no suitable
vanilla texture is available.

## Measure the reference

Use the original-size PNG to measure the artwork.
The comparison image can display a different scale.

Example: extract a diamond icon.

`find_game_asset`

```json
{"action":"extract","key":"Images/Item_182"}
```

Check the canvas dimensions, visible area, transparent margins
and pixel block size.

The canvas includes space for positioning the artwork.
Measure the visible shape separately.

Example: The vanilla Top Hat uses a 40 × 56 pixel frame.
Its visible shape in the first frame measures 20 × 16 pixels,
from x = 10 to 29 and y = 4 to 19.

Use these measurements as a starting point for a similar hat.
Adjust the shape and position to fit the player's design.


Most Terraria sprites use 2 × 2 pixel blocks.
Each block represents one logical pixel.

The logical grid is for drawing only.
A finished PNG with 2 × 2 pixel blocks is already
at game size. Use it at draw scale 1.
Do not halve its dimensions to match the logical grid.

| Game PNG | Logical drawing grid |
|---|---|
| 18 × 18 | 9 × 9 |
| 24 × 24 | 12 × 12 |
| 32 × 32 | 16 × 16 |
| 40 × 56 | 20 × 28 |

For a sprite sheet, measure one frame and check the spacing
between frames. See [sprite sheets](../2d-sheet/SKILL.md).

## Draw on the logical grid

Prefer drawing the shape, details and outline on the same logical grid.
If you draw at full resolution, check the pixel grid in the finished PNG.

Use a drawing method that fits the design.
You can use pixel patterns, lines, curves, polygons or
procedural shapes.

Use a clear silhouette, broad color areas and a few highlights.
Choose light and shadow colors from a similar vanilla sprite.

Enlarge the finished grid with nearest-neighbor scaling.
Keep the edges sharp.

### Example: Draw a blue crystal

Use the canvas dimensions of the vanilla Diamond.
Draw on a 9 × 9 grid and save an 18 × 18 PNG.

Run the script from the workspace root.
Adapt the example to the player's design and project.

```js
import { mkdirSync, writeFileSync } from "node:fs";
import { encodePng } from "./.pi/lib/art-png.ts";
import { newImage, blitNearest } from "./.pi/lib/static-art.ts";

const dir = "your_mods/crystal/.preview";
mkdirSync(dir, { recursive: true });

const rows = [
  ".........",
  "...OOO...",
  "..OHHCO..",
  ".OHCCCSO.",
  ".OCCBBSO.",
  ".OCBBSSO.",
  "..OBSSO..",
  "...OOO...",
  ".........",
];

const colors = {
  O: 0x18234aff,
  S: 0x29489aff,
  B: 0x347edbff,
  C: 0x55d1efff,
  H: 0xd6ffffff,
};

const grid = newImage(9, 9);

for (const [y, row] of rows.entries()) {
  for (const [x, cell] of [...row].entries()) {
    if (cell !== ".") {
      grid.rgba.writeUInt32BE(
        colors[cell],
        4 * (y * grid.width + x)
      );
    }
  }
}

const png = newImage(18, 18);
blitNearest(png, grid, 0, 0, 2);

writeFileSync(
  `${dir}/crystal_v1.png`,
  encodePng(png)
);
```

### Example: Draw a round gem

You can calculate the shape directly on the logical grid.

```js
const grid = newImage(12, 12);

for (let y = 0; y < 12; y++) {
  for (let x = 0; x < 12; x++) {
    const distance = Math.hypot(x - 5.5, y - 5.5);
    if (distance > 5.5) continue;

    let color = 0x398b99ff;

    if (distance > 4.5) color = 0x17374aff;
    else if (x + y < 8) color = 0xa3efddff;
    else if (x + y > 13) color = 0x255674ff;

    grid.rgba.writeUInt32BE(color, 4 * (y * 12 + x));
  }
}

const png = newImage(24, 24);
blitNearest(png, grid, 0, 0, 2);
```

## Draw outlines and shading

Check the outline colors and thickness of the vanilla reference.

Use a darker shade of the local color along the silhouette
when the design needs more contrast.
Keep thin details visible.

Examples:

- Gold trim. Use dark brown along the edge and pale yellow for highlights.
- Ice. Use dark blue along the edge and light cyan on the upper surface.
- A thin strap. Use a single dark line when a full outline would hide the strap.
- A glowing crystal. Keep the bright center and use a colored outer edge.

Check the light direction across all parts of the sprite.
For an animation, reuse the palette across frames.

### Optional outline

If the silhouette is hard to see, you can use
`process_2d_asset` to strengthen the outline.

Example: add a colored inner outline to an eight-frame crab.
The adaptive outline darkens thick edges more than thin legs.

`process_2d_asset`

```json
{
  "action": "outline",
  "source": "your_mods/crab/.preview/crab_v1.png",
  "frames": 8,
  "out": "your_mods/crab/.preview/crab_v2.png"
}
```

Example: apply uniform edge shading to a crystal.

`process_2d_asset`

```json
{
  "action": "outline",
  "source": "your_mods/crystal/.preview/crystal_v1.png",
  "outline": "uniform",
  "out": "your_mods/crystal/.preview/crystal_v2.png"
}
```

Compare the results at native size.
Keep the original version if it looks better.

## Edit part of an existing sprite

Read the original PNG with `decodePng`.
Keep the original canvas and preserve pixels outside the edit.

### Example: Add a gold highlight

Add one logical pixel to the crystal from the first example.

```js
import { readFileSync, writeFileSync } from "node:fs";
import { decodePng, encodePng } from "./.pi/lib/art-png.ts";
import { newImage, blitNearest } from "./.pi/lib/static-art.ts";

const dir = "your_mods/crystal/.preview";
const image = decodePng(
  readFileSync(`${dir}/crystal_v1.png`)
);

const mark = newImage(1, 1);
mark.rgba.writeUInt32BE(0xffdc73ff, 0);

blitNearest(image, mark, 8, 8, 2);

writeFileSync(
  `${dir}/crystal_v2.png`,
  encodePng(image)
);
```

For worn equipment, use the [try-on preview](../2d-equipment/SKILL.md#try-on-the-equipment)
to check the position and visible shape on the character.
For a tile, check the visible area and frame spacing.
For an animation, apply the change to each relevant pose.

### Inspect one frame

Use a frame or a grid only when you need exact drawing coordinates.

Example: extract the Fallen Star sheet.

`find_game_asset`

```json
{"action":"extract","key":"Images/Item_75"}
```

Example: locate a highlight on frame 2. Use the returned `item.png` path.

`preview_2d_asset`

```json
{"type":"image","source":"<item_75_png>","key":"Images/Item_75","frame":2,"grid":true}
```

The source rectangle is `[0, 52, 22, 24]`. On this 2 × 2 grid, cell (5, 7) starts at PNG pixel (10, 66).

Example: change one cell in that frame.

```python
from PIL import Image

image = Image.open("<item_75_png>").convert("RGBA")
image.paste((156, 235, 223, 255), (10, 66, 12, 68))
image.save("your_mods/star/.preview/star_sheet_v1.png")
```

Example: compare the edited frame with the original.

`preview_2d_asset`

```json
{"type":"image","source":"your_mods/star/.preview/star_sheet_v1.png","key":"Images/Item_75","compareKey":"Images/Item_75","frame":2}
```

## Repair the pixel grid

If the preview reports a grid warning and the reference uses
2 × 2 pixels, try `pixelate` on the affected PNG.
It keeps the canvas size and position. It does not add an outline
or limit the palette.

Example: repair a shield with `process_2d_asset`.

`process_2d_asset`

```json
{
  "action": "pixelate",
  "source": "your_mods/shield/.preview/shield_v1.png",
  "out": "your_mods/shield/.preview/shield_v2.png"
}
```

Check the result with `preview_2d_asset`.

`preview_2d_asset`

```json
{
  "type": "item",
  "source": "your_mods/shield/.preview/shield_v2.png"
}
```

Compare both versions at native size. Check thin lines and small details.
Repair gaps on the logical grid and preview the result again.
Use the version that best matches the game and the player's request.

Example: if a Fallen Star sheet needs repair, use the original layout to preserve the two gap rows.

`process_2d_asset`

```json
{"action":"pixelate","source":"your_mods/star/.preview/star_sheet_v1.png","key":"Images/Item_75","out":"your_mods/star/.preview/star_sheet_v2.png"}
```

Example: remove stray single pixels from a four-frame
magic book supplied by the player.
Keep the two gap rows after each frame.

`process_2d_asset`

```json
{"action":"pixelate","type":"animated_item","source":"your_mods/book/.preview/book_v1.png","frames":4,"out":"your_mods/book/.preview/book_v2.png"}
```

Review a repaired copy with the [matching preview](../2d-art/SKILL.md#choose-a-tool). Keep the original if it looks better.

## Check the result

Use `preview_2d_asset` with `image` to check the pixel grid and see the whole PNG.
The tool returns one preview with its zoom level. It does not create an Art Card.
The tool checks the input pixels before scaling the preview.
Use the original PNG coordinates when the preview wraps into rows.
Some vanilla textures use a different grid. Compare the reference before you apply `pixelate`.

Example: check a buff icon.

`preview_2d_asset`

```json
{"type":"image","source":"your_mods/star/.preview/frost_buff_v1.png"}
```

Example: check a complete hair sheet.

`preview_2d_asset`

```json
{"type":"image","source":"your_mods/star/.preview/hair_v1.png"}
```

Example: compare a custom arrow with the vanilla Wooden Arrow.

`preview_2d_asset`

```json
{"type":"image","source":"your_mods/star/.preview/arrow_v1.png","compareKey":"Images/Projectile_1"}
```

Compare the finished PNG with the vanilla reference
at native size and integer zoom.

Check the silhouette, pixel scale, outline, colors and transparency.
Check that small details remain visible at native size.

If a detail disappears, simplify its shape or increase its size
on the logical grid.

Use the relevant artwork skill for assembly, game integration
and delivery.
