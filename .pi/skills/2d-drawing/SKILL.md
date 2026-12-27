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

The examples use Python with Pillow and NumPy from Pi Desktop.
Run them from the workspace root. Adapt the paths and artwork to the project.

## Measure the reference

Use the original-size PNG to measure the artwork.
The comparison image can display a different scale.

Example: extract a diamond icon.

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

```python
from PIL import Image

sheet = Image.open("<top_hat_png>").convert("RGBA")
frame = sheet.crop((0, 0, 40, 56))
print(frame.getchannel("A").getbbox())  # (10, 4, 30, 20)
```

The box excludes the right and bottom coordinates.

Use these measurements as a starting point for a similar hat.
Adjust the shape and position to fit the player's design.

Most Terraria sprites use 2 × 2 pixel blocks.
Each block represents one logical pixel.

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

```python
from pathlib import Path
from PIL import Image

out = Path("your_mods/crystal/.preview")
out.mkdir(parents=True, exist_ok=True)
rows = [
    ".........",
    "...OOO...",
    "..OHHCO..",
    ".OHCCCSO.",
    ".OCCBBSO.",
    ".OCBBSSO.",
    "..OBSSO..",
    "...OOO...",
    ".........",
]
colors = dict(O="#18234a", S="#29489a", B="#347edb",
              C="#55d1ef", H="#d6ffff")
grid = Image.new("RGBA", (9, 9))
for y, row in enumerate(rows):
    for x, cell in enumerate(row):
        if cell != ".":
            grid.paste(colors[cell], (x, y, x + 1, y + 1))
grid.resize((18, 18), Image.Resampling.NEAREST).save(out / "crystal_v1.png")
```

### Example: Draw a round gem

You can calculate the shape directly on the logical grid.

```python
from pathlib import Path
import numpy as np
from PIL import Image

out = Path("your_mods/crystal/.preview")
out.mkdir(parents=True, exist_ok=True)
y, x = np.indices((12, 12))
r = np.hypot(x - 5.5, y - 5.5)
pixels = np.zeros((12, 12, 4), dtype=np.uint8)
pixels[r <= 5.5] = (23, 55, 74, 255)
pixels[r <= 4.5] = (57, 139, 153, 255)
pixels[(r <= 4.5) & (x + y < 8)] = (163, 239, 221, 255)
pixels[(r <= 4.5) & (x + y > 13)] = (37, 86, 116, 255)
gem = Image.fromarray(pixels)
gem.resize((24, 24), Image.Resampling.NEAREST).save(out / "gem_v1.png")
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

Example: improve the contrast of a helmet.

```json
{
  "action": "outline",
  "source": "your_mods/knight/.preview/helmet_v1.png",
  "out": "your_mods/knight/.preview/helmet_v2.png"
}
```

Example: apply uniform edge shading to a crystal.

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

Open the original PNG in RGBA mode.
Keep the original canvas and preserve pixels outside the edit.

### Example: Add a gold highlight

Add one logical pixel to the crystal from the first example.

```python
from pathlib import Path
from PIL import Image

out = Path("your_mods/crystal/.preview")
image = Image.open(out / "crystal_v1.png").convert("RGBA")
image.paste("#ffdc73", (8, 8, 10, 10))
image.save(out / "crystal_gold_v1.png")
```

For worn equipment, use the [try-on preview](../2d-equipment/SKILL.md#try-on-the-equipment)
to check the position and visible shape on the character.
For a tile, check the visible area and frame spacing.
For an animation, apply the change to each relevant pose.

## Repair the pixel grid

If the preview reports a grid warning and the reference uses
2 × 2 pixels, try `pixelate` on the affected PNG.
It keeps the canvas size and position. It does not add an outline
or limit the palette.

Example: repair a shield with `process_2d_asset`.

```json
{
  "action": "pixelate",
  "source": "your_mods/shield/.preview/shield_v1.png",
  "out": "your_mods/shield/.preview/shield_v2.png"
}
```

Check the result with `preview_2d_asset`.

```json
{
  "type": "item",
  "source": "your_mods/shield/.preview/shield_v2.png"
}
```

Compare both versions at native size. Check thin lines and small details.
Repair gaps on the logical grid and preview the result again.
Use the version that best matches the game and the player's request.

## Check the result

Compare the finished PNG with the vanilla reference
at native size and integer zoom.

Check the silhouette, pixel scale, outline, colors and transparency.
Check that small details remain visible at native size.

If a detail disappears, simplify its shape or increase its size
on the logical grid.

Use the relevant artwork skill for assembly, game integration
and delivery.
