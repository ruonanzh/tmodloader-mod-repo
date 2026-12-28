---
name: 2d-icon
description: Find, recolor and check inventory icons, status icons, NPC and boss map heads, and mod icons.
---

# Terraria icons

Follow [2D art](../2d-art/SKILL.md) for approval and delivery.
Reuse a suitable vanilla icon or [recolor it](../2d-static/SKILL.md#recolor-an-image).
Use the examples below as starting points. Adapt the keys, colors and paths.

## Find a reference

Match the icon to where the player sees it.
Use `find_game_asset` to compare candidates and extract the original PNG.
Use the returned `item.png` path in place of a PNG placeholder.

## Inventory icons

For equipment, compare the inventory icon with the worn texture.
For a placeable item, compare the inventory icon with the sprite in the world after placement.
Keep the main shape and colors recognizable at inventory size.

Example: compare the Cobalt Shield icon and worn sheet.

`find_game_asset`

```json
{"action":"preview","keys":["Images/Item_156","Images/Acc_Shield_1"]}
```

See [item art](../2d-item/SKILL.md) for shared textures, food and animated items.

## Buff and debuff icons

Choose a symbol that the player can recognize in the status bar.
The vanilla examples below are 32 × 32 pixels.

`find_game_asset`

```json
{"action":"preview","keys":["Images/Buff_2","Images/Buff_20"]}
```

Example: use a frost palette for a regeneration buff.

`find_game_asset`

```json
{"action":"extract","key":"Images/Buff_2"}
```

`process_2d_asset`

```json
{"action":"recolor","type":"image","source":"<Buff_2_png>","mode":"gradient","gradient":["#07182C","#127BC5","#9CEFFF","#FFFFFF"],"out":"your_mods/star/.preview/frost_buff_v1.png"}
```

See [buffs](../buff/SKILL.md#buff-icons-and-localization) for registration and text.

## NPC and boss map heads

Use [asset links](../../../docs/game-data/asset-links.tsv) to find related heads.
Check which variant or phase uses each head. Keep the dimensions of each reference.

Example: the Guide has different normal and Shimmer heads.
The dialogue portrait is a separate image.

`find_game_asset`

```json
{"action":"preview","keys":["Images/NPC_Head_1","Images/NPC_Head_72","Images/TownNPCs/Portraits/Portrait_Guide"]}
```

Example: compare the two phases of the Eye of Cthulhu.

`find_game_asset`

```json
{"action":"preview","keys":["Images/NPC_Head_Boss_0","Images/NPC_Head_Boss_1"]}
```

## Mod icons

Place `icon.png` (80 × 80) at the mod source root.
For an optional `icon_small.png` (30 × 30), keep the clearest part of the design.

## Check and deliver

Example: inspect the finished buff icon with `preview_2d_asset`.

`preview_2d_asset`

```json
{"type":"image","source":"your_mods/star/.preview/frost_buff_v1.png"}
```

Check the icon at native size. Share the finished PNG with the related artwork.
Reuse the matching Art Card when available.
