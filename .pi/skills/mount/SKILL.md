---
name: mount
description: Create a mount or change riding speed, flight or jump behavior.
---

# Mounts

Connect the [item](../item/SKILL.md) to the mount with `Item.DefaultToMount`. Set `MountData.buff` to the riding buff. In the [buff](../buff/SKILL.md), keep the player on the correct mount while the buff is active.

Use a similar vanilla mount to check the [frame layout](../2d-sheet/SKILL.md), texture layers and rider offsets. Check the offset for each frame.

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

## Test the change

Adapt the [example test](../../../reference/effect-tests/mount.cs) to the request. Compare both directions and a stationary jump. Check mounting, landing and dismounting in the client.
