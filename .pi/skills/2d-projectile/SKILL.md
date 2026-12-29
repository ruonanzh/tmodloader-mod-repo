---
name: 2d-projectile
description: Create sprites for projectiles, pets, minions and sentries.
---

# Projectile, pet and summon artwork

Follow [2D art](../2d-art/SKILL.md) for artwork selection,
player images and approval.

Use [projectiles](../projectile/SKILL.md) for projectile
behavior and drawing.
Use [summons](../summon/SKILL.md) for pets, minions
and sentries.

For a pet that lives in a house, follow
[town NPC artwork](../2d-town-npc/SKILL.md).

## Find a reference

Choose a vanilla projectile with a similar purpose,
shape and movement.

Search [projectiles](../../../docs/game-data/projectiles.tsv)
by name or ID.

Example: find a pet.

`find_game_asset`

```json
{"action":"search","type":"Projectile","query":"Puppy"}
```

Example: compare an arrow, a spear and a magic projectile.

`find_game_asset`

```json
{
  "action": "preview",
  "keys": [
    "Images/Projectile_1",
    "Images/Projectile_195",
    "Images/Projectile_309"
  ]
}
```

Example: compare a pet, a light pet, a minion and a sentry.

`find_game_asset`

```json
{
  "action": "preview",
  "keys": [
    "Images/Projectile_334",
    "Images/Projectile_211",
    "Images/Projectile_191",
    "Images/Projectile_308"
  ]
}
```

Check `Main.projFrames` for the frame count.
Check `Projectile.cs` and `Main.cs` when the frame layout
or drawing direction is unclear.

| Artwork | Texture | Frames |
|---|---|---|
| Wooden Arrow | `Images/Projectile_1` | 1 |
| Puppy | `Images/Projectile_334` | 11 |
| Wisp | `Images/Projectile_211` | 10 |
| Pygmy | `Images/Projectile_191` | 18 |
| Frost Hydra | `Images/Projectile_308` | 10 |

For custom layouts, see [sprite sheets](../2d-sheet/SKILL.md).

## Projectile artwork

Use the projectile texture for the object in flight.
Use the item texture for its inventory icon.

Prefer a suitable vanilla texture or recolor it with
`process_2d_asset`.

Keep the original facing direction and rotation center
when reusing vanilla movement.

Example: recolor a Wooden Arrow for an ice arrow.

`find_game_asset`

```json
{"action":"extract","key":"Images/Projectile_1"}
```

`process_2d_asset`

```json
{
  "action": "recolor",
  "type": "image",
  "source": "<Projectile_1_png>",
  "mode": "gradient",
  "gradient": ["#07182C", "#127BC5", "#9CEFFF"],
  "out": "your_mods/star/.preview/arrow_v1.png"
}
```

Check the finished projectile.

`preview_2d_asset`

```json
{
  "type": "image",
  "source": "your_mods/star/.preview/arrow_v1.png"
}
```

For trails, particles and light, follow
[visual effects](../visual-effects/SKILL.md#choose-the-artwork).

## Pets

A vanity pet follows the player.
A light pet also provides illumination.

Choose a reference with similar movement.
A ground pet can have separate walking, jumping
and catch-up poses.

Recolor the complete sheet.
Keep its dimensions, frame order and transparent margins.

Example: give the Puppy a violet palette.

`find_game_asset`

```json
{"action":"extract","key":"Images/Projectile_334"}
```

`process_2d_asset`

```json
{
  "action": "recolor",
  "type": "image",
  "source": "<Projectile_334_png>",
  "mode": "gradient",
  "gradient": ["#29152E", "#9A65C2", "#F6DFFF"],
  "out": "your_mods/star/.preview/puppy_v1.png"
}
```

Example: inspect the Wisp and its summoning item.

`find_game_asset`

```json
{
  "action": "preview",
  "keys": ["Images/Projectile_211", "Images/Item_1183"]
}
```

Check the visible colors together with the light
applied by the game.

## Minions

A minion follows its owner and attacks enemies.

Check which frames the minion uses for movement
and attacks. A ranged minion can fire a separate projectile.

Example: compare the Pygmy, its spear and its summoning staff.

`find_game_asset`

```json
{
  "action": "preview",
  "keys": [
    "Images/Projectile_191",
    "Images/Projectile_195",
    "Images/Item_1157"
  ]
}
```

Example: recolor the Pygmy sheet.

`find_game_asset`

```json
{"action":"extract","key":"Images/Projectile_191"}
```

`process_2d_asset`

```json
{
  "action": "recolor",
  "type": "image",
  "source": "<Projectile_191_png>",
  "mode": "hue",
  "targetColor": "#389A74",
  "out": "your_mods/star/.preview/pygmy_v1.png"
}
```

## Sentries

A sentry attacks from a fixed position.

Check the support, aiming direction and firing poses.
Some sentries select a frame according to the target angle.

Example: compare the Frost Hydra, its attack and its staff.

`find_game_asset`

```json
{
  "action": "preview",
  "keys": [
    "Images/Projectile_308",
    "Images/Projectile_309",
    "Images/Item_1572"
  ]
}
```

The Frost Hydra uses five aiming directions.
Each direction has two poses.

Example: recolor the Frost Hydra sheet.

`find_game_asset`

```json
{"action":"extract","key":"Images/Projectile_308"}
```

`process_2d_asset`

```json
{
  "action": "recolor",
  "type": "image",
  "source": "<Projectile_308_png>",
  "mode": "hue",
  "targetColor": "#DE6938",
  "out": "your_mods/star/.preview/hydra_v1.png"
}
```

## Generate with AI

If the player explicitly requests AI generation,
follow [static images](../2d-static/SKILL.md) for a single
projectile sprite.

For an animated pet, minion or sentry, follow
[character animation](../2d-animation/SKILL.md).

Choose the actions that match the requested behavior.

| Character | Example actions |
|---|---|
| Ground pet | Walk, jump |
| Flying pet | Fly |
| Light pet | Hover |
| Ground minion | Walk, attack |
| Flying minion | Fly, attack |
| Sentry | Aim, fire |

Use the same approved starting frame for each action
of the same character.

When the game creates an attack projectile separately,
prepare its artwork separately.

## Check ground contact

For a pet or minion that walks on the ground,
use a standing frame.

Keep the game draw scale at 1.

Example: compare the Puppy with the Guide.

`preview_2d_asset`

```json
{
  "type": "on_ground",
  "source": "your_mods/star/.preview/puppy_v1.png",
  "frames": 11,
  "frame": 0
}
```

Example: check a ground minion.

`preview_2d_asset`

```json
{
  "type": "on_ground",
  "source": "your_mods/star/.preview/pygmy_v1.png",
  "frames": 18,
  "frame": 0
}
```

Use the final PNG. Subtract `Bottom transparent margin` from
the frame height to locate the bottom edge of the visible sprite.
Check that this edge is at the feet.

Follow [projectile drawing](../projectile/SKILL.md#align-a-grounded-projectile)
to calculate the drawing offset.

## Preview and deliver

Use `preview_2d_asset` to check the finished animation.

Example: preview the Puppy.

`preview_2d_asset`

```json
{
  "type": "animation",
  "source": "your_mods/star/.preview/puppy_v1.png",
  "frames": 11,
  "actions": {
    "Stand": [0],
    "Walk": [1,2,3,4,5,6],
    "Catch up": [7,8,9,10]
  }
}
```

Example: preview the Pygmy.

`preview_2d_asset`

```json
{
  "type": "animation",
  "source": "your_mods/star/.preview/pygmy_v1.png",
  "frames": 18,
  "actions": {
    "Stand": [0],
    "Walk": [5,6,7,8,9,10],
    "Attack": [1,2,3]
  }
}
```

Example: compare the Frost Hydra's aiming and firing poses.

`preview_2d_asset`

```json
{
  "type": "animation",
  "source": "your_mods/star/.preview/hydra_v1.png",
  "frames": 10,
  "actions": {
    "Aim": [0,2,4,6,8],
    "Fire": [1,3,5,7,9]
  }
}
```

Check the original facing direction, visible size
and action transitions.

For pets and summons, check the matching
[item and buff icons](../2d-icon/SKILL.md).

Share the selected PNG and any matching Animation Art Card.
Include the custom item and buff icons when applicable.
