---
name: 2d-animation
description: Create starting frames, generate motion videos and prepare animated sprite sheets for NPCs, enemies, bosses, pets, minions and mounts.
---

# Character animation

Follow [Terraria pixel art](../2d-art/SKILL.md) for
artwork selection and paid generation.

## Choose the actions

Choose actions that support the requested behavior.
Reuse poses and movement code where appropriate.

Choose one starting pose for the character.
Use the same approved starting frame for all actions.

Examples:

| Character | Actions |
|---|---|
| Ground animal | Run |
| Flying creature | Fly |
| Humanoid enemy | Walk, attack |
| Town NPC | Walk, interaction |
| Pet | Follow |
| Minion | Follow, attack |
| Mount | Run or fly |
| Boss | Fly, attack |

For an existing character, check its frame layout and
drawing code. See [sprite sheets](../2d-sheet/SKILL.md).

## Choose the character size

Use the player's requested size when available.
For a new character, compare its visible size with
similar vanilla characters.

Include the character's equipment, wings and tail.
The tool adds space for movement.

Examples of visible sizes in vanilla Terraria:

| Character | Size in pixels |
|---|---|
| Butterfly | 22 × 20 |
| Bunny | 28 × 26 |
| Cave Bat | 26 × 18 |
| Guide | 26 × 46 |
| Zombie | 34 × 46 |
| Skeleton Archer | 42 × 52 |
| Hornet minion | 34 × 34 |
| Unicorn mount | 78 × 64 |
| Queen Bee | 150 × 134 |
| Eye of Cthulhu | 110 × 152 |

These sizes are examples from individual frames.
Adapt them to the requested design.

The NPC width and height in the game data describe
the hitbox. They can differ from the visible size.

## Create a starting frame

Choose a pose that shows the character, equipment
and facing direction.

Set `size` to the desired width and height of the
character in game pixels. The tool preserves the
aspect ratio and centers the character.

Use `generate_2d_asset`. Adapt these examples to the
player's request.

### Small animal

`generate_2d_asset`

```json
{
  "action": "generate",
  "type": "first_frame",
  "prompt": "A small amethyst fox with large ears, violet fur and a fluffy white-tipped tail. Standing on all four legs, facing left.",
  "reference": "your_mods/crystal/.preview/fox_reference.png",
  "size": [60, 42],
  "out": "your_mods/crystal/.preview/fox_v1.png"
}
```

### Town NPC

`generate_2d_asset`

```json
{
  "action": "generate",
  "type": "first_frame",
  "prompt": "A raccoon gardener wearing a sunflower straw hat and a green apron. Stand upright facing left.",
  "size": [48, 48],
  "out": "your_mods/gardener/.preview/raccoon_v1.png"
}
```

### Humanoid enemy

`generate_2d_asset`

```json
{
  "action": "generate",
  "type": "first_frame",
  "prompt": "A masked assassin in a crimson hood and dark leather armor. Hold a silver saber low. Stand in profile facing left.",
  "size": [64, 52],
  "out": "your_mods/assassin/.preview/assassin_v1.png"
}
```

### Boss

`generate_2d_asset`

```json
{
  "action": "generate",
  "type": "first_frame",
  "prompt": "A frost dragon with crystal horns, skeletal wings and a long tail. Hover in profile facing left with wings raised.",
  "size": [164, 132],
  "out": "your_mods/frost/.preview/dragon_v1.png"
}
```

### Mount from a player image

`generate_2d_asset`

```json
{
  "action": "generate",
  "type": "first_frame",
  "prompt": "A mechanical wolf mount with a leather saddle. Stand on all four legs facing left. No rider.",
  "playerRef": "your_mods/wolf/.preview/player_wolf.png",
  "size": [96, 64],
  "out": "your_mods/wolf/.preview/mount_v1.png"
}
```

## Adjust the character size

Reuse the saved raw PNG to change the character
size before approval.

Example: make the fox smaller.

`generate_2d_asset`

```json
{
  "action": "finish",
  "type": "first_frame",
  "source": "your_mods/crystal/.preview/fox_v1.raw.png",
  "size": [48, 32],
  "out": "your_mods/crystal/.preview/fox_v2.png"
}
```

## Review the starting frame

Open the First Frame Card. Check the design,
game size and facing direction.

Share the card and starting frame with the player.

```md
[First Frame Card](your_mods/assassin/.preview/assassin_v1.modpage.html)

[First Frame PNG](your_mods/assassin/.preview/assassin_v1.first.png)
```

Ask the player to approve the starting frame before
generating motion.

Use the same approved First Frame PNG and animation
canvas size for all actions of the character.

## Generate motion

Use `generate_2d_asset` with the approved First Frame PNG.

Describe the action, its direction and important poses.
Use the player's motion requirements.

### Walking

Example: keep the assassin walking in place.

`generate_2d_asset`

```json
{
  "action": "generate",
  "type": "video",
  "firstFrame": "your_mods/assassin/.preview/assassin_v1.first.png",
  "prompt": "Walk briskly in place. Alternate both legs through full strides. Swing the opposite arms. Keep the saber low.",
  "out": "your_mods/assassin/.preview/walk_v1.mp4"
}
```

### Flying

Example: repeat a complete wingbeat.

`generate_2d_asset`

```json
{
  "action": "generate",
  "type": "video",
  "firstFrame": "your_mods/frost/.preview/dragon_v1.first.png",
  "prompt": "Hover in place. Raise both wings, spread them outward, sweep them below the body and raise them again. Repeat the wingbeat.",
  "out": "your_mods/frost/.preview/fly_v1.mp4"
}
```

### Attacking

Example: return to the starting stance after one strike.

`generate_2d_asset`

```json
{
  "action": "generate",
  "type": "video",
  "firstFrame": "your_mods/assassin/.preview/assassin_v1.first.png",
  "lastFrame": "your_mods/assassin/.preview/assassin_v1.first.png",
  "prompt": "Draw the saber back. Step forward and slash once. Return to the starting stance.",
  "out": "your_mods/assassin/.preview/attack_v1.mp4"
}
```

### Casting

Example: the game creates the ice projectile separately.

`generate_2d_asset`

```json
{
  "action": "generate",
  "type": "video",
  "firstFrame": "your_mods/frost/.preview/dragon_v1.first.png",
  "lastFrame": "your_mods/frost/.preview/dragon_v1.first.png",
  "prompt": "Draw the head back. Charge a blue glow in the throat. Open the jaws and thrust the head forward. Return to the starting pose. Do not show the projectile.",
  "out": "your_mods/frost/.preview/cast_v1.mp4"
}
```

## Resume a pending video

Use the saved task ID.

`generate_2d_asset`

```json
{
  "action": "resume",
  "type": "video",
  "taskId": "<task_id>"
}
```

Keep the source MP4 for offline frame selection.

## Select frames

Use the numbered Frame Sheet to choose the poses.

The sheet shows up to 24 evenly sampled frames.
Each label is an original video frame number.
You can also select frames between the samples.

For a repeating action, look for one complete cycle.
Check the transition from the last selected pose
to the first.

For an attack, include preparation, release and recovery.

The frame numbers below are examples from individual
videos. Select frames from the current video.

## Finish the animation

Use the `Animation canvas` dimensions returned by
`first_frame` for every action of the character.

For one action, use automatic trimming.
For multiple actions, keep the same canvas until
you combine the actions.

### Uniform sampling

`process_2d_asset`

```json
{
  "action": "animate",
  "type": "video",
  "source": "your_mods/frost/.preview/fly_v1.mp4",
  "size": [366, 294],
  "out": "your_mods/frost/.preview/fly_v1.png"
}
```

### Select a walking cycle

`process_2d_asset`

```json
{
  "action": "animate",
  "type": "video",
  "source": "your_mods/assassin/.preview/walk_v1.mp4",
  "size": [144, 116],
  "trim": false,
  "frames": [24, 27, 30, 33, 36, 39, 42, 45],
  "duration": 0.8,
  "out": "your_mods/assassin/.preview/walk_v1.png"
}
```

### Select an attack

`process_2d_asset`

```json
{
  "action": "animate",
  "type": "video",
  "source": "your_mods/assassin/.preview/attack_v1.mp4",
  "size": [144, 116],
  "trim": false,
  "frames": [0, 20, 46, 48, 55, 74],
  "duration": 0.8,
  "out": "your_mods/assassin/.preview/attack_v1.png"
}
```

### Example: Select a fast attack

The Frame Sheet shows the raised claws at frame 54
and the impact at frame 58.
Include frame 57 to show the downward movement.

`process_2d_asset`

```json
{
  "action": "animate",
  "type": "video",
  "source": "your_mods/tide_crab/.preview/slam_v1.mp4",
  "size": [160, 94],
  "trim": false,
  "frames": [0, 8, 16, 24, 52, 57, 58, 60, 72, 84, 92, 96],
  "duration": 1.05,
  "out": "your_mods/tide_crab/.preview/slam_v1.png"
}
```

### Select a greeting

`process_2d_asset`

```json
{
  "action": "animate",
  "type": "video",
  "source": "your_mods/gardener/.preview/greet_v1.mp4",
  "size": [108, 108],
  "frames": [0, 8, 12, 16, 20, 24, 30, 38, 46, 51, 55, 59, 62, 65, 70],
  "duration": 1.25,
  "out": "your_mods/gardener/.preview/greet_v1.png"
}
```

### Hold a pose

Repeat the charging pose to extend the preparation.

`process_2d_asset`

```json
{
  "action": "animate",
  "type": "video",
  "source": "your_mods/frost/.preview/cast_v1.mp4",
  "size": [366, 294],
  "trim": false,
  "frames": [0, 18, 43, 43, 43, 54, 86, 96],
  "duration": 1.2,
  "out": "your_mods/frost/.preview/cast_v1.png"
}
```

## Adjust playback

Reuse the MP4 and selected frames for local changes.

Example: play a four-frame wingbeat in 0.4 seconds.

`process_2d_asset`

```json
{
  "action": "animate",
  "type": "video",
  "source": "your_mods/frost/.preview/fly_v1.mp4",
  "size": [366, 294],
  "trim": false,
  "frames": [4, 12, 21, 29],
  "duration": 0.4,
  "out": "your_mods/frost/.preview/fly_v2.png"
}
```

## Integrate the animation

Use the frame size, frame count and timing of the
finished sprite sheet.

Keep the game draw scale at 1.

Keep the same facing direction across actions.
Check the original facing direction of player-supplied artwork.

For a grounded character, check the feet and bottom
transparent margin of a standing frame in the final PNG.
Recalculate the drawing offset after trimming.

If the character changes position when switching
actions, adjust the draw origin or position.

[Combine the actions](../2d-sheet/SKILL.md#combine-character-animations)
when the game expects one sheet.

Follow the relevant coding examples:

- [NPCs](../npc/SKILL.md#animate-a-custom-npc)
- [Bosses](../boss/SKILL.md#animate-an-encounter)
- [Town NPCs](../town-npc/SKILL.md#use-custom-animations)
- [Pets and minions](../summon/SKILL.md#animate-a-companion)
- [Mounts](../mount/SKILL.md#animate-a-mount)

For approved game client tests, check action transitions and both facing directions.

## Deliver the animation card

Open the Animation Art Card. Check the movement,
silhouette and playback speed.

If you edit or combine the finished sheets,
[preview the final animation](../2d-sheet/SKILL.md#preview-an-animation).

Use the APNG from the final sheet when available. Share the card and finished sprite sheet with the player.

```md
![Animation preview](your_mods/assassin/.preview/assassin_actions_v1.preview.apng)

[Animation Art Card](your_mods/assassin/.preview/assassin_actions_v1.modpage.html)

[Sprite Sheet PNG](your_mods/assassin/.preview/assassin_actions_v1.png)
```
