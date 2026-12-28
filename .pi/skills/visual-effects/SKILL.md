---
name: visual-effects
description: Create particles, light, trails and animated effects.
---

# Visual effects

Keep damage and collision in the gameplay code. Draw effects on the client. Use vanilla dust for particles, `Lighting.AddLight` for light or the [projectile](../projectile/SKILL.md) position history for a trail.

## Choose the artwork

Follow [2D art](../2d-art/SKILL.md). Reuse or recolor a static image or a complete animation. For custom dust, set `dust.frame` in `OnSpawn` to select a static image.

For an animated effect, keep the cell size and order of the [sprite sheet](../2d-sheet/SKILL.md). The default ModDust draw origin is (4, 4).
For a trail, check the [projectile texture](../2d-projectile/SKILL.md#projectile-artwork) and the positions used to draw it.

Match the effect to its draw call. Use `find_game_asset` to compare these examples.

`find_game_asset`

```json
{"action":"preview","keys":["Images/Dust","Images/ItemFlame_105","Images/Glow_1","Images/Gore_1","Images/Chains_1","Images/Extra_113"]}
```

Use the relevant cell from a shared sheet such as `Dust`.
For a new item flame, tModLoader looks for the item texture path with `_Flame` appended.
Check glow masks against the base sprite. Check fragments, beams and chains at their draw origin.

Example: recolor a flame and keep its transparent edges.

`find_game_asset`

```json
{"action":"extract","key":"Images/ItemFlame_105"}
```

`process_2d_asset`

```json
{"action":"recolor","type":"image","source":"<ItemFlame_105_png>","mode":"gradient","gradient":["#07182C","#127BC5","#9CEFFF","#FFFFFF"],"out":"your_mods/star/.preview/flame_v1.png"}
```

`preview_2d_asset`

```json
{"type":"image","source":"your_mods/star/.preview/flame_v1.png"}
```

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

## Optional tests

See the [example](../../../reference/effect-tests/visual-effects.cs). Change the frame duration and check the last frame. The script checks timing. Check the visible effect in the client.
