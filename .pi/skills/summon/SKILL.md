---
name: summon
description: Create a vanity pet, light pet, minion or sentry.
---

# Pets, minions and sentries

Use an [item](../item/SKILL.md) to summon a [projectile](../projectile/SKILL.md). Use a [town NPC](../town-npc/SKILL.md) for a pet that lives in a house.

- Vanity pet. Link the item to its projectile and [buff](../buff/SKILL.md). Set `Main.projPet` and `Main.vanityPet` for their respective types.
- Light pet. Use `Main.lightPet` for the buff. Add light at the projectile on the client.
- Minion. Set the slot cost and targeting behavior. Keep the minion alive while its owner has the buff.
- Sentry. Set `Projectile.sentry`, use the sentry lifetime and update the owner's turret count.

Check the owner before spawning a companion in [multiplayer](../multiplayer/SKILL.md).
Follow [pet, minion and sentry artwork](../2d-projectile/SKILL.md)
for textures, animation and previews.

## Inspection examples

Follow [game inspection](../game-inspector/SKILL.md) for open questions. Check projectile hooks and find an item that summons a pet.

Example for `inspect_game_api`.

```json
{"action":"members","target":"Terraria.ModLoader.ModProjectile"}
```

Example for `inspect_game_code`.

```json
{"action":"search","target":"DefaultToVanitypet(","context":1,"limit":3}
```

## C# example

In a minion projectile, set the slot cost and damage class. Add movement and attack logic separately.

```csharp
public override void SetDefaults()
{
    Projectile.minion = true;
    Projectile.minionSlots = 0.5f;
    Projectile.friendly = true;
    Projectile.DamageType = DamageClass.Summon;
}
```

## Animate a companion

Use [projectile artwork](../2d-projectile/SKILL.md)
for references, recoloring and animation.

Set the frame count in `ModProjectile.SetStaticDefaults()`.
Select a frame in the projectile's AI.

For a companion that walks on the ground, follow
[projectile drawing](../projectile/SKILL.md#align-a-grounded-projectile).

Check the [item and buff icons](../2d-icon/SKILL.md)
that accompany the summon.

### Flying pet

Example: a four-frame bat animation.

```csharp
public override void SetStaticDefaults()
{
    Main.projPet[Type] = true;
    Main.projFrames[Type] = 4;
}
```

Add this example to the movement AI.

```csharp
Projectile.frame = (Projectile.frameCounter / 6) % 4;
Projectile.frameCounter++;
```

### Ground pet

Example: use the first pose for standing and seven running poses for movement.

```csharp
if (System.Math.Abs(Projectile.velocity.X) < 0.1f)
{
    Projectile.frame = 0;
    Projectile.frameCounter = 0;
}
else
{
    Projectile.frame = (Projectile.frameCounter / 6) % 7;
    Projectile.frameCounter++;
}
```

Register seven frames for this example.
Check the feet when switching between standing and running.
Check the body position during flight.
For a projectile with extra updates, account for the number of AI updates per game tick.

## Optional tests

See the [example](../../../reference/effect-tests/summon.cs). Change the expected slot cost. In the client, summon two companions and dismiss them. Check the owner and the slot count.
