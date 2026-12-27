---
name: 2d-equipment
description: Recolor and preview armor, vanity items, wings and accessories on a character.
---

# Equipment artwork

Follow [Terraria pixel art](../2d-art/SKILL.md) for approval, review and integration.
For cell mapping and previews, see [sprite sheets](../2d-sheet/SKILL.md).

Choose vanilla equipment with a similar shape. Follow [static images](../2d-static/SKILL.md#recolor-an-image) to recolor each complete sheet, including animated wings. Keep the original frame layout. Use the same palette for the [item icon](../2d-item/SKILL.md).

If the player requests AI generation, explain that small worn sprites often lose distinct features. Recommend recoloring first.

Check PlayerDrawSet, PlayerDrawLayers and EquipLoader when the layer or frame is unclear.
For a 360 by 224 copper coat, columns 0 and 1 hold torso and shoulder parts across four rows.
Columns 2 through 6 hold arm poses. Columns 7 and 8 hold four stretch levels.
Check for a glow layer before treating a 448-row texture as one coat.

Preserve empty cells. Check the torso, shoulders and arms together.
If a sleeve crosses the wrong shoulder, check the layer and cell mapping before redrawing.

Check movement, dyes, vanity overrides and removal in the game
when they affect the requested design.

## Try on the equipment

Use `preview_2d_asset` to preview vanilla references
and new or modified worn textures.

Use the worn sprite sheets for `head`, `body`, `legs`,
`back` and `wings`.
See [item artwork](../2d-item/SKILL.md) for inventory icons.

Compare the separate equipment with its appearance
on the character. Both preview images use the same zoom.

The Art Card shows movement and highlights the corresponding
cells in the original sprite sheets.

### Example: A helmet

```json
{
  "type": "wearable",
  "source": {
    "head": "your_mods/knight/.preview/helmet_v1.png"
  }
}
```

### Example: A complete armor set

```json
{
  "type": "wearable",
  "source": {
    "head": "your_mods/knight/.preview/helmet_v1.png",
    "body": "your_mods/knight/.preview/body_v1.png",
    "legs": "your_mods/knight/.preview/legs_v1.png"
  }
}
```

### Example: A backpack

```json
{
  "type": "wearable",
  "source": {
    "back": "your_mods/traveler/.preview/backpack_v1.png"
  }
}
```

### Example: Wings

```json
{
  "type": "wearable",
  "source": {
    "wings": "your_mods/phoenix/.preview/wings_v1.png"
  }
}
```

### Check the worn appearance

Compare the equipped character with the player's request.

Examples:

- A hat covers more of the face than intended.
  Check the size and vertical position of the hat.

- A decoration is visible in the separate sprite but
  disappears on the character.
  Check which layer covers it and adjust its position.

- A detail is visible in both images but is hard to distinguish.
  Check its shape, color contrast and outline.

- A shoulder appears in the wrong position.
  Check the composite frame and layer mapping.

### Example: Check a revised design

Preview the revised PNG with the other selected equipment.

```json
{
  "type": "wearable",
  "source": {
    "head": "your_mods/knight/.preview/helmet_v2.png",
    "body": "your_mods/knight/.preview/body_v1.png",
    "legs": "your_mods/knight/.preview/legs_v1.png",
    "wings": "your_mods/knight/.preview/wings_v1.png"
  }
}
```

The preview is an offline simulation.
Check custom drawing and animation in the game when needed.

### Deliver the design card

Share the final Art Card and worn PNG links with the player.

Example:

```markdown
[Art Card](your_mods/knight/.preview/helmet_v2.modpage.html)

[Finished PNG](your_mods/knight/.preview/helmet_v2.png)
```
