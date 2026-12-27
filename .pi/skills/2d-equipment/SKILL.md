---
name: 2d-equipment
description: Recolor armor, vanity items, wings and accessories.
---

# Recolor armor, vanity items, wings and accessories

Follow [Terraria pixel art](../2d-art/SKILL.md) for approval, review and integration.
For cell mapping and previews, see [sprite sheets](../2d-sheet/SKILL.md).

Choose vanilla equipment with a similar shape. Follow [static images](../2d-static/SKILL.md#recolor-an-image) to recolor each complete sheet, including animated wings. Keep the original frame layout. Use the same palette for the [item icon](../2d-item/SKILL.md).

If the player requests AI generation, explain that small worn sprites often lose distinct features. Recommend recoloring first.

Check PlayerDrawSet, PlayerDrawLayers and EquipLoader when the layer or frame is unclear.
For a 360 by 224 copper coat, columns 0 and 1 hold torso and shoulder parts across four rows.
Columns 2 through 6 hold arm poses. Columns 7 and 8 hold four stretch levels.
Check for a glow layer before treating a 448-row texture as one coat.

Review the torso, shoulders and arms alone and together. Preserve empty cells.
Check seams on both body types while the character walks, jumps, sits and raises the arms. Compare both facing directions. Check dyes, vanity overrides and removal.
If a sleeve crosses the wrong shoulder, check the layer and cell mapping before redrawing.
