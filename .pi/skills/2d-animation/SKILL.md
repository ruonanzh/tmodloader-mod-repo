---
name: 2d-animation
description: Create starting frames and generate motion videos for NPCs, enemies, bosses, pets, minions and mounts.
---

# Character animation

Follow [Terraria pixel art](../2d-art/SKILL.md) for
artwork selection and paid generation.

## Choose the actions

Choose actions that support the requested behavior.
Reuse poses and movement code where appropriate.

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

Use `generate_2d_asset`. Adapt these examples to the
player's request.

### Small animal

```json
{
  "action": "generate",
  "type": "first_frame",
  "prompt": "A small amethyst fox with large ears, violet fur and a fluffy white-tipped tail. Standing on all four legs, facing left.",
  "reference": "your_mods/crystal/.preview/fox_reference.png",
  "size": [60, 42],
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
  "size": [84, 56],
  "out": "your_mods/assassin/.preview/assassin_v1.png"
}
```

### Boss

```json
{
  "action": "generate",
  "type": "first_frame",
  "prompt": "A frost dragon with crystal horns, skeletal wings and a long tail. Hover in profile facing left with wings raised.",
  "size": [224, 152],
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
  "size": [96, 64],
  "out": "your_mods/wolf/.preview/mount_v1.png"
}
```

## Adjust the framing

Reuse the saved raw PNG to change the framing offline.

Example: leave more room for a sword attack.

```json
{
  "action": "finish",
  "type": "first_frame",
  "source": "your_mods/assassin/.preview/assassin_v1.raw.png",
  "size": [84, 56],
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

Reuse the approved starting frame for the character's
other actions when it fits the requested motion.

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
  "firstFrame": "your_mods/assassin/.preview/assassin_v1.first.png",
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
