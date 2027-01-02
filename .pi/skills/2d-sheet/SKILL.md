---
name: 2d-sheet
description: Measure a Terraria sprite sheet, map replacement frames or preview layered sprites.
---

# Terraria sprite sheets

Follow [2D art](../2d-art/SKILL.md) for approval, integration and validation.

## Measure the original

Use `find_game_asset` to compare or extract original textures.
Search by name when the resource key is unknown.

Example: compare three ore tile sheets.

`find_game_asset`

```json
{
  "action": "preview",
  "source": "vanilla",
  "keys": [
    "Images/Tiles_6",
    "Images/Tiles_7",
    "Images/Tiles_8"
  ]
}
```

For a recolor, use the original sprite sheet.
Keep its dimensions, frame layout and transparency.

When creating or changing a layout, check the frame size,
spacing, layers and draw position.
Use `inspect_game_api` and `inspect_game_code`
when the layout or drawing behavior is unclear.

Cells can be poses, states, styles or layers.
Do not infer the frame count from the aspect ratio alone.

Example: extract the Guide sheet. Use `item.layout` when available.

`find_game_asset`

```json
{"action":"extract","key":"Images/TownNPCs/Guide_Default"}
```

`singleFrame` shows a representative pose. It does not define the complete layout.

Example: inspect a recolor that keeps the original layout.

`preview_2d_asset`

```json
{"type":"image","source":"your_mods/forest/.preview/guide_v1.png","key":"Images/TownNPCs/Guide_Default"}
```

For a custom vertical sheet, use the finished frame count. For other layouts, inspect the full PNG and use the draw code to locate each part.

Example: inspect the third pose from the [walking cycle](../2d-animation/SKILL.md#select-a-walking-cycle). Video frame 30 is frame 2 in this eight-frame PNG.

`preview_2d_asset`

```json
{"type":"image","source":"your_mods/assassin/.preview/walk_v1.png","frames":8,"frame":2}
```

For vanilla NPCs, check `npcFrameCount` in
[NPCs](../../../docs/game-data/npcs.tsv),
[enemies](../../../docs/game-data/enemies.tsv)
or [bosses](../../../docs/game-data/bosses.tsv).

## Compare single frames

Example: browse vanilla helmets.

`find_game_asset`

```json
{"action":"preview","type":"Armor_Head","singleFrame":true}
```

Example: compare selected helmets.

`find_game_asset`

```json
{
  "action": "preview",
  "keys": ["Images/Armor_Head_1", "Images/Armor_Head_13", "Images/Armor_Head_16"],
  "singleFrame": true
}
```

Example: extract a group of shield textures for a script.

`find_game_asset`

```json
{"action":"batch","type":"Acc_Shield"}
```

Use the returned manifest to locate the original PNGs.

## Assemble locally

Use a local script from the workspace root. Import `decodePng` and `encodePng` from `.pi/lib/art-png.ts`.
Use `cut` from `.pi/lib/battle-art.ts` to extract a rectangle in PNG pixels.
For existing layouts, `.pi/lib/battle-art-tool.ts` exports `assemble`. Check the layout against the draw calls.
Keep the original intact. Write a new PNG in the bound project and compare changed cells and gaps.

Item_75 has eight cells. Each cell is 22 by 26 pixels. The visible area is 22 by 24.
With a 26-pixel stride, cell 3 begins at y=78. Preserve the two gap rows.
For layered previews, composite from back to front. Check timing, dyes, alignment and occlusion in the client.

## Compare a frame with the Guide

With `animation`, use `frame` only for a single pose. This creates no Art Card or APNG.

Example: check frame 3 of an eight-frame walk cycle.

`preview_2d_asset`

```json
{"type":"animation","source":"<sprite_sheet_png>","frames":8,"frame":3,"onGround":true}
```

The comparison keeps the original facing direction.
Both sprites use the same pixel scale.

The bottom transparent margin is measured in original pixels.
The lowest visible pixel may be part of a weapon, tail
or other equipment.

For a character that walks on the ground, use a standing frame.
Subtract `Bottom transparent margin` from the frame height to
locate the bottom edge of the visible sprite.
Check that this edge is at the feet.
Use the same ground anchor throughout the walk cycle.

The preview aligns the visible sprite with the ground.
Check the drawing code for the actual position in the game.

## Preview an animation

Use a vertical sprite sheet with equal frame heights.
Use the frame count from the game or the mod.

Example: play a recolored Bunny sheet.

`preview_2d_asset`

```json
{"type":"animation","source":"your_mods/star/.preview/bunny_v1.png","frames":7}
```

Example: play a four-frame flight cycle.

`preview_2d_asset`

```json
{"type":"animation","source":"your_mods/star/.preview/bat_v1.png","frames":4,"duration":0.4,"onGround":false}
```

The first preview shows all frames in sheet order.

With `onGround` and game textures, the second preview
shows the Guide and frame 0 at the same pixel scale.
Compare their visible size and facing direction.

Both sprites are aligned to the ground for comparison.
The preview does not apply the mod's drawing code.

Use the Art Card to check movement and playback speed.

## Combine character animations

Use the same approved starting frame, animation canvas
and pixel block size for all actions.

Keep the original canvas when processing each action.

If the game uses separate textures, keep the matching
canvas dimensions.

For one vertical sprite sheet, combine the actions
in playback order and trim them together.

Example: combine eight walking frames and six
attack frames.

```sh
node tools/art-card/examples/combine-actions.mjs \
  your_mods/assassin/.preview/walk_v1.png \
  your_mods/assassin/.preview/attack_v1.png \
  your_mods/assassin/.preview/assassin_actions_v1.png \
  --frame-height 116
```

- Walk: frames 0 through 7.
- Attack: frames 8 through 13.

Example: preview both actions from the combined sheet.

`preview_2d_asset`

```json
{
  "type": "animation",
  "source": "your_mods/assassin/.preview/assassin_actions_v1.png",
  "frames": 14,
  "duration": 0.8,
  "actions": {
    "Walk": [0, 1, 2, 3, 4, 5, 6, 7],
    "Attack": [8, 9, 10, 11, 12, 13]
  }
}
```

Use the returned frame size and bottom margin
for game integration.
Keep the original pixel grid.
For approved game client tests, check the transition between actions.

In this example, the APNG shows Walk. The Art Card plays both Walk and Attack.
Share the Animation Art Card and the finished sprite sheet.
