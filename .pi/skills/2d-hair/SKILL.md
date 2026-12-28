---
name: 2d-hair
description: Design and check normal and under-hat hairstyles.
---

# Design and check normal and under-hat hairstyles

Follow [Terraria pixel art](../2d-art/SKILL.md) for approval, review and integration.
For cell mapping and previews, see [sprite sheets](../2d-sheet/SKILL.md).

Choose a vanilla style with the requested shape. Recolor its normal and under-hat sheets together.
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
Check both sheets with `preview_2d_asset` using `image`. Hair color in the game can change the result.

Each sheet has 14 cells. Body frames 0 through 6 use cell 0. Body frames 7 through 19 use cells 1 through 13.

For a stride of 56, verify whether the draw call samples 54 or 56 rows. Check the actual width of 40 or 42 pixels.

Repeat the check with actual hat textures and uncovered hair. Compare light and dark dyes. Compare hats that reveal hair with hats that hide hair. Then remove the hat.
If a strand clips, repair the affected silhouette and check every body frame that uses the cell.
