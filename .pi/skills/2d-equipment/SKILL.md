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

For approved game client tests, check movement, dyes,
vanity overrides and removal when relevant.

## Find the worn texture

Match the item key in [equipment.tsv](../../../docs/game-data/equipment.tsv) to its slot.
The item ID selects the inventory icon. Use the slot value for the worn texture.
Check each populated slot. A pair of gloves can use both hands.

| Equipment column | EquipType | Texture prefix in Images | Preview key |
|---|---|---|---|
| handOnSlot | HandsOn | `Acc_HandsOn` | `handsOn` |
| handOffSlot | HandsOff | `Acc_HandsOff` | `handsOff` |
| frontSlot | Front | `Acc_Front` | `front` |
| shoeSlot | Shoes | `Acc_Shoes` | `shoes` |
| waistSlot | Waist | `Acc_Waist` | `waist` |
| shieldSlot | Shield | `Acc_Shield` | `shield` |
| neckSlot | Neck | `Acc_Neck` | `neck` |
| faceSlot | Face | `Acc_Face` | `face` |
| balloonSlot | Balloon | `Acc_Balloon` | `balloon` |
| beardSlot | Beard | `Acc_Beard` | `beard` |

For new hand accessories, use the composite sheets under `Images/Accessories/`.
Check the arm cells in `PlayerDrawLayers`. For balloons, check the attachment point and animation.

Example: compare both hands of the Power Glove. Its two slots use different numbers.

`find_game_asset`

```json
{"action":"preview","keys":["Images/Accessories/Acc_HandsOn_10","Images/Accessories/Acc_HandsOff_5"]}
```

Example: recolor the worn Cobalt Shield. Item 156 uses shield slot 1.

`find_game_asset`

```json
{"action":"extract","key":"Images/Acc_Shield_1"}
```

`process_2d_asset`

```json
{"action":"recolor","type":"image","source":"<Acc_Shield_1_png>","mode":"hue","targetColor":"#AB58EC","out":"your_mods/star/.preview/shield_v1.png"}
```

`preview_2d_asset`

```json
{"type":"wearable","source":{"shield":"your_mods/star/.preview/shield_v1.png"}}
```

Use `image` to inspect the complete sheet.
Use `wearable` to check its position and overlap on the character.

## Try on the equipment

Use `preview_2d_asset` to preview vanilla references
and new or modified worn textures.

Use the worn sprite sheets for the selected equipment slots.
Preview related layers together.
See [inventory icons](../2d-icon/SKILL.md#inventory-icons) for the matching icon
and [item artwork](../2d-item/SKILL.md) for its in-game views.

Check the zoom shown for each image before comparing them.
The two images show the standing pose by default.
Use `frame` to inspect a player pose. The tool selects the matching
cells from each layer. A pose number can refer to different cells
on different sheets. A single-pose preview saves no files.

Example: check the sleeves and shield during a swing.

`preview_2d_asset`

```json
{
  "type": "wearable",
  "source": {
    "body": "your_mods/knight/.preview/body_v1.png",
    "shield": "your_mods/knight/.preview/shield_v1.png"
  },
  "frame": 2
}
```

Use the Art Card to check movement and the corresponding
cells in the original sprite sheets.

### Example: A helmet

`preview_2d_asset`

```json
{
  "type": "wearable",
  "source": {
    "head": "your_mods/knight/.preview/helmet_v1.png"
  }
}
```

### Example: A complete armor set

`preview_2d_asset`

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

`preview_2d_asset`

```json
{
  "type": "wearable",
  "source": {
    "back": "your_mods/traveler/.preview/backpack_v1.png"
  }
}
```

### Example: Wings

`preview_2d_asset`

```json
{
  "type": "wearable",
  "source": {
    "wings": "your_mods/phoenix/.preview/wings_v1.png"
  }
}
```

Example: Both hands of a pair of gloves.

`preview_2d_asset`

```json
{
  "type": "wearable",
  "source": {
    "handsOn": "<Acc_HandsOn_10_png>",
    "handsOff": "<Acc_HandsOff_5_png>"
  }
}
```

Example: A mask, beard and scarf.

`preview_2d_asset`

```json
{
  "type": "wearable",
  "source": {
    "face": "your_mods/star/.preview/mask_v1.png",
    "beard": "your_mods/star/.preview/beard_v1.png",
    "neck": "your_mods/star/.preview/scarf_v1.png"
  }
}
```

Example: A belt and boots with armor.

`preview_2d_asset`

```json
{
  "type": "wearable",
  "source": {
    "body": "your_mods/star/.preview/armor_v1.png",
    "legs": "your_mods/star/.preview/legs_v1.png",
    "waist": "your_mods/star/.preview/belt_v1.png",
    "shoes": "your_mods/star/.preview/boots_v1.png"
  }
}
```

Example: Front and back accessories.

`preview_2d_asset`

```json
{
  "type": "wearable",
  "source": {
    "front": "your_mods/star/.preview/front_v1.png",
    "back": "your_mods/star/.preview/backpack_v1.png"
  }
}
```

Example: A balloon.

`preview_2d_asset`

```json
{
  "type": "wearable",
  "source": {
    "balloon": "your_mods/star/.preview/balloon_v1.png"
  }
}
```

Check the attachment point and movement in the Art Card.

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

`preview_2d_asset`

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
For approved game client tests, check custom drawing and animation.

### Deliver the design card

Share the final Art Card and worn PNG links with the player.
Use the equipped character PNG for a static view.

Example:

```markdown
[Art Card](your_mods/knight/.preview/helmet_v2.modpage.html)

[Finished PNG](your_mods/knight/.preview/helmet_v2.png)
```
