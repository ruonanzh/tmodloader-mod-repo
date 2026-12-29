---
name: 2d-npc
description: Create sprites for enemies, critters and bosses.
---

# Enemy, critter and boss artwork

Follow [2D art](../2d-art/SKILL.md) for artwork selection,
player images and approval.

Use [NPCs](../npc/SKILL.md) or [bosses](../boss/SKILL.md)
for game integration.

## Find a reference

Choose a vanilla NPC with a similar body shape, movement
and animation layout.

Check `npcFrameCount` in [NPCs](../../../docs/game-data/npcs.tsv).

Example: find a beetle.

`find_game_asset`

```json
{"action":"search","type":"NPC","query":"Beetle"}
```

Example: compare a slime, a zombie and a snail.

`find_game_asset`

```json
{"action":"preview","keys":["Images/NPC_1","Images/NPC_3","Images/NPC_359"]}
```

Example: compare vanilla bosses.

`find_game_asset`

```json
{"action":"preview","keys":["Images/NPC_4","Images/NPC_50"]}
```

For a [vertical sheet](../2d-sheet/SKILL.md), divide the PNG height by the frame
count to get the frame height.

| NPC | Texture | Frames |
|---|---|---|
| Blue Slime | `Images/NPC_1` | 2 |
| Zombie | `Images/NPC_3` | 3 |
| Snail | `Images/NPC_359` | 6 |
| Eye of Cthulhu | `Images/NPC_4` | 6 |
| King Slime | `Images/NPC_50` | 6 |

For segmented enemies and bosses with multiple phases,
check which textures and frames each part or phase uses.
Check the [boss map heads](../2d-icon/SKILL.md#npc-and-boss-map-heads)
for each phase.

## Reuse or recolor

Reuse a suitable vanilla sprite sheet or recolor the
complete sheet with `process_2d_asset`.

Keep the frame dimensions, order and transparent margins.

Example: recolor a zombie with a frost palette.

`find_game_asset`

```json
{"action":"extract","key":"Images/NPC_3"}
```

`process_2d_asset`

```json
{
  "action": "recolor",
  "type": "image",
  "source": "<NPC_3_png>",
  "mode": "gradient",
  "gradient": ["#101B38", "#498BD6", "#D8F8FF"],
  "out": "your_mods/frost/.preview/zombie_v1.png"
}
```

Example: recolor the Eye of Cthulhu.

`find_game_asset`

```json
{"action":"extract","key":"Images/NPC_4"}
```

`process_2d_asset`

```json
{
  "action": "recolor",
  "type": "image",
  "source": "<NPC_4_png>",
  "mode": "hue",
  "targetColor": "#9B56DE",
  "out": "your_mods/star/.preview/eye_v1.png"
}
```

Some NPCs use a color tint in the game.
Check the drawing code when the displayed colors differ
from the texture.

## Generate with AI

If the player explicitly requests AI generation, follow
[character animation](../2d-animation/SKILL.md).

Choose the actions that match the requested behavior.

| Character | Example actions |
|---|---|
| Ground enemy | Walk, attack |
| Flying enemy | Fly, attack |
| Critter | Walk or fly |
| Ground boss | Walk, charge |
| Flying boss | Fly, cast |

Use the same approved starting frame for all actions
of the same character.

## Preview and deliver

Example: check a zombie that walks on the ground.

`preview_2d_asset`

```json
{"type":"on_ground","source":"your_mods/frost/.preview/zombie_v1.png","frames":3}
```

Example: check a large boss that walks on the ground.

`preview_2d_asset`

```json
{"type":"on_ground","source":"your_mods/forest/.preview/boar_v1.png","frames":16}
```

Keep the game draw scale at 1.
For default NPC drawing at scale 1, set `DrawOffsetY` to the
standing frame's bottom margin in the final PNG minus 4 pixels.

Use `preview_2d_asset` to check the finished animation.

Example: preview a recolored zombie.

`preview_2d_asset`

```json
{
  "type": "animation",
  "source": "your_mods/frost/.preview/zombie_v1.png",
  "frames": 3
}
```

Example: preview a boss with walking and charging actions.

`preview_2d_asset`

```json
{
  "type": "animation",
  "source": "your_mods/forest/.preview/boar_v1.png",
  "frames": 16,
  "actions": {
    "Walk": [0,1,2,3,4,5,6,7],
    "Charge": [8,9,10,11,12,13,14,15]
  }
}
```

Compare the original facing direction and visible size
with the Guide.

For default NPC drawing, use a left-facing sprite or
adjust the [drawing direction](../npc/SKILL.md#set-the-facing-direction).

For grounded characters, check the standing frame and
[align the feet](../npc/SKILL.md#align-a-grounded-npc).

Share the Animation Art Card, the selected sprite sheet
and any custom map heads.
