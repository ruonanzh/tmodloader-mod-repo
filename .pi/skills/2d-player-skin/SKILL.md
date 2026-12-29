---
name: 2d-player-skin
description: Change a shared base player part and preview its layers.
---

# Change a shared base player part and preview its layers

Follow [Terraria pixel art](../2d-art/SKILL.md) for approval, review and integration.
For cell mapping and previews, see [sprite sheets](../2d-sheet/SKILL.md).

Confirm that the player wants a base appearance change. Route removable clothing to [equipment](../2d-equipment/SKILL.md).
Trace PlayerTextureID and PlayerDataInitializer. For each variant, list the inherited files and parts. Identify which other variants or characters use the same files.
For outerwear, inspect parts 6 and 13 and verify inheritance from variant 0 or 4.
Reuse or recolor the matching vanilla layer. Check the other layers before changing a shared texture.
Keep its transparent pixels and frame layout.

Example: recolor the shirt layer of the first variant. Check the sleeves and the color applied by the game.

`find_game_asset`

```json
{"action":"extract","key":"Images/Player_0_6"}
```

`process_2d_asset`

```json
{"action":"recolor","type":"image","source":"<Player_0_6_png>","mode":"gradient","gradient":["#07182C","#127BC5","#9CEFFF","#FFFFFF"],"out":"your_mods/star/.preview/shirt_v1.png"}
```

Use the original player texture name as the key in `player`.
Use `body` for removable body armor.

Example: A recolored base shirt.

`preview_2d_asset`

```json
{
  "type": "wearable",
  "source": {
    "player": {
      "Player_0_6": "your_mods/star/.preview/shirt_v1.png"
    }
  },
  "appearance": {
    "skinVariant": 0,
    "shirtColor": "#FFFFFF"
  }
}
```

Example: A custom face and skin.

`preview_2d_asset`

```json
{
  "type": "wearable",
  "source": {
    "player": {
      "Player_0_0": "your_mods/star/.preview/face_v1.png",
      "Player_0_3": "your_mods/star/.preview/torso_v1.png",
      "Player_0_10": "your_mods/star/.preview/legs_v1.png"
    }
  },
  "appearance": {
    "skinVariant": 0,
    "skinColor": "#FFFFFF"
  }
}
```

Example: Check the shirt under armor.

`preview_2d_asset`

```json
{
  "type": "wearable",
  "source": {
    "player": {
      "Player_0_6": "your_mods/star/.preview/shirt_v1.png"
    },
    "body": "your_mods/star/.preview/armor_v1.png"
  },
  "appearance": {
    "skinVariant": 0,
    "shirtColor": "#FFFFFF"
  }
}
```

Player_0_0 measures 40 by 1118. Keep its shortened last cell. Check the visible pixels before recoloring a layer. Player_0_13 can be empty.

Compare the base, equipped appearance and removal. Check dye, occlusion and an unselected variant in both directions.
If an unintended character changes, restore the shared file. Propose a separate wearable or a targeted drawing change before continuing.

## Deliver the design card

Share the Art Card and the selected player textures.
Use the character PNG in chat and on the Mod Page.
