---
name: 2d-town-npc
description: Create sprites, variants and map heads for town NPCs and town pets.
---

# Town NPC artwork

Follow [2D art](../2d-art/SKILL.md) for artwork selection,
player images and approval.

Use [town NPCs](../town-npc/SKILL.md) for game integration.

## Find a reference

Choose a vanilla resident with a similar body shape,
clothing and movement.

Check [NPCs](../../../docs/game-data/npcs.tsv) for the
frame count and [asset links](../../../docs/game-data/asset-links.tsv)
for related textures.

Example: find the Guide.

`find_game_asset`

```json
{"action":"search","type":"NPC","query":"Guide"}
```

Example: compare the Guide's body, map head and dialogue portrait.

`find_game_asset`

```json
{
  "action": "preview",
  "keys": [
    "Images/TownNPCs/Guide_Default",
    "Images/NPC_Head_1",
    "Images/TownNPCs/Portraits/Portrait_Guide"
  ]
}
```

Check which textures the game uses for the requested change.
A resident can have separate normal and Shimmer textures.
Town pets can have several appearances.

Some residents reuse their body texture during parties.
Check the normal and Shimmer variants separately.

Edit only the textures that affect the requested appearance.

See [town NPC profiles](../town-npc/SKILL.md#change-an-existing-town-npcs-appearance)
for game integration.

The Guide's body sheet measures 40 × 1456 pixels.
It contains 26 frames of 40 × 56 pixels.

| Frames | Use |
|---|---|
| 0 | Standing |
| 1 | Airborne |
| 2–15 | Walking |
| 16–20 | Interaction poses |
| 21–25 | Additional action poses |

Check the frame selection code when using another resident
or a custom layout.

## Reuse or recolor

Reuse a suitable vanilla resident or recolor the complete
sprite sheet with `process_2d_asset`.

Keep the original frame order, dimensions and margins.

Example: recolor the complete Guide sheet in violet.

`find_game_asset`

```json
{"action":"extract","key":"Images/TownNPCs/Guide_Default"}
```

`process_2d_asset`

```json
{
  "action": "recolor",
  "type": "image",
  "source": "<Guide_Default_png>",
  "mode": "hue",
  "targetColor": "#9159CE",
  "out": "your_mods/star/.preview/resident_v1.png"
}
```

Select the colors from the actual source image.
Check that the complete requested area has changed.

Example: change all shirt colors on the Guide's normal
sprite sheet to dark green. Keep the hair and skin unchanged.

`process_2d_asset`

```json
{
  "action": "recolor",
  "type": "image",
  "source": "<Guide_Default_png>",
  "mode": "map",
  "map": {
    "#A7A67D": "#336F5A",
    "#C6C4AA": "#4D977D",
    "#686854": "#1F4A3A",
    "#8B8B6B": "#285C49",
    "#7C7C61": "#245442",
    "#949371": "#2B614E",
    "#A5A487": "#326E59",
    "#C5C3A9": "#4C957C",
    "#75755D": "#225140",
    "#858567": "#265846",
    "#A1A079": "#306A55",
    "#6B6B56": "#204C3C",
    "#414132": "#16372B",
    "#4F5242": "#1A4032"
  },
  "out": "your_mods/star/.preview/guide_green_v1.png"
}
```

If clothing shares colors with other parts, see
[recolor a selected area](../2d-static/SKILL.md#recolor-a-selected-area).

Update the [map head](../2d-icon/SKILL.md#npc-and-boss-map-heads)
or dialogue portrait only if the game uses it
and the requested change affects it.

## Generate with AI

If the player explicitly requests AI generation, follow
[character animation](../2d-animation/SKILL.md).

For a walking resident, start with a standing pose and
a walk cycle. Add other actions when the design needs them.

When reusing the Guide's animation, match its [frame layout](../2d-sheet/SKILL.md).
Place the walking poses in frames 2 through 15.

Keep the head, clothing and equipment consistent
across all actions.

## Preview and deliver

Example: check a resident that walks on the ground.

`preview_2d_asset`

```json
{"type":"on_ground","source":"your_mods/star/.preview/resident_v1.png","frames":26}
```

Keep the game draw scale at 1.
For default NPC drawing at scale 1, set `DrawOffsetY` to the
standing frame's bottom margin in the final PNG minus 4 pixels.

Use `preview_2d_asset` to check the finished animation.

Example: preview a resident with the Guide's frame layout.

`preview_2d_asset`

```json
{
  "type": "animation",
  "source": "your_mods/star/.preview/resident_v1.png",
  "frames": 26,
  "actions": {
    "Stand": [0],
    "Walk": [2,3,4,5,6,7,8,9,10,11,12,13,14,15]
  }
}
```

Compare the original facing direction, visible size
and foot position with the Guide.

The Guide's original sprite faces left.
When reusing its animation, use a left-facing sheet.

Check the transition between standing and walking.
Follow [town NPC animation](../town-npc/SKILL.md#use-custom-animations)
for drawing offsets and frame selection.

Share the Animation Art Card, the selected sprite sheet
and the map head.
