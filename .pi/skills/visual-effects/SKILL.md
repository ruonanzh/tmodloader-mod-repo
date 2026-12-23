---
name: visual-effects
description: Create particles, light, trails and animated effects.
---

# Visual effects

Keep damage and collision in the gameplay code. Draw effects on the client. Use vanilla dust for particles, `Lighting.AddLight` for light or the [projectile](../projectile/SKILL.md) position history for a trail.

## Choose the artwork

Follow [2D art](../2d-art/SKILL.md). Reuse or recolor a static image or a complete animation. For custom dust, set `dust.frame` in `OnSpawn` to select a static image.

If the player requests AI art, describe the static image or the complete sequence in one prompt. For an animation, arrange the images in a [sprite sheet](../2d-sheet/SKILL.md). Check the cell size and order before playback. The default ModDust draw origin is (4, 4).

## Inspection examples

Follow [game inspection](../game-inspector/SKILL.md) for open questions. Check ModDust hooks and how the loader sets the initial frame.

Example for `inspect_game_api`.

```json
{"action":"members","target":"Terraria.ModLoader.ModDust"}
```

Example for `inspect_game_code`.

```json
{"action":"search","target":"dust.frame.Y %= 30","context":1,"limit":3}
```

## C# example

In a ModDust, play three 8 × 8 frames in one column. Each cell is 10 pixels high. Return false to handle the update here.

```csharp
public override void OnSpawn(Dust dust)
{
    dust.frame = new Microsoft.Xna.Framework.Rectangle(0, 0, 8, 8);
    dust.fadeIn = 0f;
}

public override bool Update(Dust dust)
{
    int age = (int)dust.fadeIn++;
    if (age >= 12)
        dust.active = false;
    else
        dust.frame.Y = age / 4 * 10;
    return false;
}
```

## Test the change

Adapt the [example test](../../../reference/effect-tests/visual-effects.cs) to the request. Change the frame duration and check the last frame. The script checks timing. Check the visible effect in the client.
