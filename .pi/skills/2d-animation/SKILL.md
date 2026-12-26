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

Choose one frame size and starting pose for the
character. Leave room for the widest and tallest
planned movements.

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

## Create a starting frame

Choose a pose that shows the character, equipment
and facing direction.

Check the character at game size. Adjust the canvas
and framing together before generating motion.

Use `generate_2d_asset`. Adapt these examples to the
player's request.

### Small animal

```json
{
  "action": "generate",
  "type": "first_frame",
  "prompt": "A small amethyst fox with large ears, violet fur and a fluffy white-tipped tail. Standing on all four legs, facing left.",
  "reference": "your_mods/crystal/.preview/fox_reference.png",
  "size": [80, 56],
  "framing": "compact",
  "out": "your_mods/crystal/.preview/fox_v1.png"
}
```

### Humanoid

```json
{
  "action": "generate",
  "type": "first_frame",
  "prompt": "A masked assassin in a crimson hood and dark leather armor. Hold a silver saber low. Stand in profile facing left.",
  "size": [112, 88],
  "out": "your_mods/assassin/.preview/assassin_v1.png"
}
```

### Boss

```json
{
  "action": "generate",
  "type": "first_frame",
  "prompt": "A frost dragon with crystal horns, skeletal wings and a long tail. Hover in profile facing left with wings raised.",
  "size": [368, 296],
  "framing": "wide",
  "out": "your_mods/frost/.preview/dragon_v1.png"
}
```

### Mount from a player image

```json
{
  "action": "generate",
  "type": "first_frame",
  "prompt": "A mechanical wolf mount with a leather saddle. Stand on all four legs facing left. No rider.",
  "playerRef": "your_mods/wolf/.preview/player_wolf.png",
  "size": [128, 96],
  "out": "your_mods/wolf/.preview/mount_v1.png"
}
```

## Adjust the framing

Reuse the saved raw PNG to adjust the starting frame
before approval.

Example: increase the canvas and leave more room
for a sword attack.

```json
{
  "action": "finish",
  "type": "first_frame",
  "source": "your_mods/assassin/.preview/assassin_v1.raw.png",
  "size": [144, 116],
  "framing": "wide",
  "out": "your_mods/assassin/.preview/assassin_v2.png"
}
```

## Review the starting frame

Open the First Frame Card. Check the design, game size,
facing direction and room for movement.

Share the card and starting frame with the player.

```md
[First Frame Card](your_mods/assassin/.preview/assassin_v2.modpage.html)

[First Frame PNG](your_mods/assassin/.preview/assassin_v2.first.png)
```

Ask the player to approve the starting frame before
generating motion.

Use the same approved First Frame PNG and game frame
size for all actions of the character.

## Generate motion

Use `generate_2d_asset` with the approved First Frame PNG.

Describe the action, its direction and important poses.
Use the player's motion requirements.

### Walking

Example: keep the assassin walking in place.

```json
{
  "action": "generate",
  "type": "video",
  "firstFrame": "your_mods/assassin/.preview/assassin_v2.first.png",
  "prompt": "Walk briskly in place. Alternate both legs through full strides. Swing the opposite arms. Keep the saber low.",
  "out": "your_mods/assassin/.preview/walk_v1.mp4"
}
```

### Flying

Example: repeat a complete wingbeat.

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

```json
{
  "action": "generate",
  "type": "video",
  "firstFrame": "your_mods/assassin/.preview/assassin_v2.first.png",
  "lastFrame": "your_mods/assassin/.preview/assassin_v2.first.png",
  "prompt": "Draw the saber back. Step forward and slash once. Return to the starting stance.",
  "out": "your_mods/assassin/.preview/attack_v1.mp4"
}
```

### Casting

Example: the game creates the ice projectile separately.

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

```json
{
  "action": "resume",
  "type": "video",
  "taskId": "<task_id>"
}
```

Keep the source MP4 for offline frame selection.

## Select frames

Read the numbered Frame Sheet.

For a repeating action, look for one complete cycle.
Check the transition from the last selected pose
to the first.

For an attack, include preparation, release and recovery.

The frame numbers below are examples from individual
videos. Select frames from the current video.

## Finish the animation

Use `process_2d_asset` with the game frame size
of the approved starting frame.

### Uniform sampling

```json
{
  "action": "animate",
  "type": "video",
  "source": "your_mods/frost/.preview/fly_v1.mp4",
  "size": [368, 296],
  "out": "your_mods/frost/.preview/fly_v1.png"
}
```

### Select a walking cycle

```json
{
  "action": "animate",
  "type": "video",
  "source": "your_mods/assassin/.preview/walk_v1.mp4",
  "size": [144, 116],
  "frames": [24, 26, 28, 29, 30, 31, 33, 35, 37, 39, 41, 43, 45, 46],
  "duration": 1.4,
  "out": "your_mods/assassin/.preview/walk_v1.png"
}
```

### Select an attack

```json
{
  "action": "animate",
  "type": "video",
  "source": "your_mods/assassin/.preview/attack_v1.mp4",
  "size": [144, 116],
  "frames": [0, 20, 46, 48, 55, 74],
  "duration": 0.8,
  "out": "your_mods/assassin/.preview/attack_v1.png"
}
```

### Hold a pose

Repeat the charging pose to extend the preparation.

```json
{
  "action": "animate",
  "type": "video",
  "source": "your_mods/frost/.preview/cast_v1.mp4",
  "size": [368, 296],
  "frames": [0, 18, 43, 43, 43, 54, 86, 96],
  "duration": 1.2,
  "out": "your_mods/frost/.preview/cast_v1.png"
}
```

## Adjust playback

Reuse the MP4 and selected frames for local changes.

Example: play a four-frame wingbeat in 0.4 seconds.

```json
{
  "action": "animate",
  "type": "video",
  "source": "your_mods/frost/.preview/fly_v1.mp4",
  "size": [368, 296],
  "frames": [4, 12, 21, 29],
  "duration": 0.4,
  "out": "your_mods/frost/.preview/fly_v2.png"
}
```

## Integrate the animation

Use the returned frame count and timing when writing
the animation code.

Compare matching poses when switching actions.

Keep the game draw scale at 1. Use the draw origin
and position to align the character. Use integer
multiples for deliberate enlargement.

Use separate PNGs or
[combine the actions](../2d-sheet/SKILL.md#combine-character-animations)
when the game expects one sheet.

Follow the relevant coding examples:

- [NPCs](../npc/SKILL.md#animate-a-custom-npc)
- [Bosses](../boss/SKILL.md#animate-an-encounter)
- [Town NPCs](../town-npc/SKILL.md#use-custom-animations)
- [Pets and minions](../summon/SKILL.md#animate-a-companion)
- [Mounts](../mount/SKILL.md#animate-a-mount)

Check action transitions and both facing directions in the game.

## Deliver the animation card

Open the Animation Art Card. Check the movement,
silhouette and playback speed.

Share the card and finished sprite sheet with the player.

```md
[Animation Art Card](your_mods/assassin/.preview/attack_v1.modpage.html)

[Sprite Sheet PNG](your_mods/assassin/.preview/attack_v1.png)
```
