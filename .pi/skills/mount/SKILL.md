---
name: mount
description: Create a mount or change riding speed, flight or jump behavior.
---

# Mounts

Connect the [item](../item/SKILL.md) to the mount with `Item.DefaultToMount`. Set `MountData.buff` to the riding buff. In the [buff](../buff/SKILL.md), keep the player on the correct mount while the buff is active.

See [mount artwork](../2d-mount/SKILL.md) for texture layers, frame spacing, riding previews and matching icons.
Check the rider offset for each frame.

## Inspection examples

Follow [game inspection](../game-inspector/SKILL.md) for open questions. Check movement hooks and find a mount item.

Example for `inspect_game_api`.

```json
{"action":"members","target":"Terraria.ModLoader.ModMount"}
```

Example for `inspect_game_code`.

```json
{"action":"search","target":"DefaultToMount(","context":1,"limit":3}
```

## C# example

In a ModMount, increase jump height only while the rider moves quickly.

```csharp
public override void JumpHeight(Player mountedPlayer, ref int jumpHeight, float xVelocity)
{
    if (System.Math.Abs(xVelocity) >= 4f)
        jumpHeight += 2;
}
```

## Animate a mount

Use [character animation](../2d-animation/SKILL.md) for the mount without a rider.
Check the saddle position and the space occupied by the mounted player.

Example: the vanilla Bunny mount uses seven frames.
Standing uses frame 0. Running uses frames 0 through 6.
The airborne pose uses frame 5.

Add the relevant settings to `SetStaticDefaults()`.
Use the full sheet dimensions, including frame gaps.

```csharp
MountData.textureWidth = 62;
MountData.textureHeight = 434;
MountData.totalFrames = 7;

MountData.standingFrameStart = 0;
MountData.standingFrameCount = 1;
MountData.standingFrameDelay = 12;

MountData.runningFrameStart = 0;
MountData.runningFrameCount = 7;
MountData.runningFrameDelay = 12;

MountData.inAirFrameStart = 5;
MountData.inAirFrameCount = 1;
MountData.inAirFrameDelay = 12;

MountData.playerYOffsets =
    new int[] { 14, 14, 16, 18, 22, 22, 14 };
```

Use the saddle position in each frame to adjust the rider offsets for a custom mount.
Running speed affects the default frame progression.
For speed-dependent behavior, compare different speeds.

If the mount uses multiple texture layers, check their alignment with the rider in both directions.

## Optional tests

The [mount example](../../../reference/effect-tests/mount.cs)
shows how to check movement in both directions and a stationary jump.

Use the game client to verify mounting, landing and dismounting.
