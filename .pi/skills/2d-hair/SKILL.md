---
name: 2d-hair
description: Design and check normal and under-hat hairstyles.
---

# Design and check normal and under-hat hairstyles

Follow [Terraria pixel art](../2d-art/SKILL.md) for approval, review and integration.
For cell mapping and previews, see [sprite sheets](../2d-sheet/SKILL.md).

## Find a reference

Choose a vanilla hairstyle with the requested shape.

Example: browse normal hairstyles.

`find_game_asset`

```json
{"action":"preview","type":"Player_Hair","singleFrame":true}
```

Example: compare normal and under-hat hair for two candidates.

`find_game_asset`

```json
{
  "action": "preview",
  "keys": [
    "Images/Player_Hair_65",
    "Images/Player_HairAlt_65",
    "Images/Player_Hair_87",
    "Images/Player_HairAlt_87"
  ],
  "singleFrame": true
}
```

Use `wearable` to check promising candidates with the requested headgear.

## Recolor the hairstyle

Recolor the normal and under-hat sheets together.
Use the same palette. Keep each silhouette and check the back hair and collar order in `PlayerDrawLayers`.

Example: give style 65 violet shading.

`find_game_asset`

```json
{"action":"extract","key":"Images/Player_Hair_65"}
```

`process_2d_asset`

```json
{"action":"recolor","type":"image","source":"<Player_Hair_65_png>","mode":"gradient","gradient":["#1D123A","#7852BC","#F0DEFF"],"out":"your_mods/star/.preview/hair_v1.png"}
```

`find_game_asset`

```json
{"action":"extract","key":"Images/Player_HairAlt_65"}
```

`process_2d_asset`

```json
{"action":"recolor","type":"image","source":"<Player_HairAlt_65_png>","mode":"gradient","gradient":["#1D123A","#7852BC","#F0DEFF"],"out":"your_mods/star/.preview/hair_alt_v1.png"}
```

For a new `ModHair`, the default `AltTexture` uses the normal texture path with `_Alt` appended.
Use `image` to inspect the complete sheets.
Use `wearable` to check the hairstyle on a character.
Hair color in the game can change the result.

Example: Normal hair.

`preview_2d_asset`

```json
{
  "type": "wearable",
  "source": {
    "hair": "your_mods/star/.preview/hair_v1.png"
  },
  "appearance": {
    "hairStyle": 65,
    "hairColor": "#FFFFFF"
  }
}
```

Example: Hair under a hat.

`preview_2d_asset`

```json
{
  "type": "wearable",
  "source": {
    "head": "<hat_png>",
    "hairAlt": "your_mods/star/.preview/hair_alt_v1.png"
  },
  "appearance": {
    "hairStyle": 65,
    "hairMode": "hat",
    "hairColor": "#FFFFFF"
  }
}
```

Example: Check a different hair color.

`preview_2d_asset`

```json
{
  "type": "wearable",
  "source": {
    "hair": "your_mods/star/.preview/hair_v1.png"
  },
  "appearance": {
    "hairStyle": 65,
    "hairColor": "#C78B52"
  }
}
```

Each sheet has 14 cells. Body frames 0 through 6 use cell 0. Body frames 7 through 19 use cells 1 through 13.

For a stride of 56, verify whether the draw call samples 54 or 56 rows. Check the actual width of 40 or 42 pixels.

Check the hair around the hat, face and collar.
Check the back hair during movement.
Use the hair mode that matches the headgear.
If a strand clips, repair the affected silhouette and check every body frame that uses the cell.

## Deliver the design card

Share the Art Card and the selected hair textures.
Use the character PNG in chat and on the Mod Page.
