---
name: projectile
description: Create or modify Terraria projectile behavior with tModLoader. Covers firing, movement, tile collision, NPC hits, lifetime and projectile ownership.
---

# Projectiles

Use `ModProjectile` for a new projectile type. Use `GlobalProjectile` for changes to an existing type.

If the player asks how a projectile works, search [projectiles.tsv](../../../docs/game-data/projectiles.tsv) by name or ID. Use `inspect_game_api` for the hook signatures and `inspect_game_code` for the default values, AI and callers. For a confirmed change, follow [mod-creator](../mod-creator/SKILL.md).

If an existing projectile already has the behavior the player wants, set `Item.shoot` to its `ProjectileID`. If only one weapon should change the shot, use its item hooks. See [items](../item/SKILL.md).

See [summons](../summon/SKILL.md) for companions and [visual effects](../visual-effects/SKILL.md) for trails.

## Create a projectile

Set instance defaults in `SetDefaults()`. Set shared properties such as `Main.projFrames[Type]` in `SetStaticDefaults()`. Confirm that the frame count matches the texture. Use the vanilla asset key in `Texture` to reuse game art. See [projectile art](../2d-projectile/SKILL.md) for frame and rotation checks.

For example, create a magic bolt that falls faster on each AI update until it reaches its downward speed limit. This example uses one AI update per game tick.

```csharp
using System;
using Terraria.ID;
using Terraria.ModLoader;

namespace MyMod;

public sealed class ArcBolt : ModProjectile
{
    public override string Texture =>
        $"Terraria/Images/Projectile_{ProjectileID.DiamondBolt}";

    public override void SetDefaults()
    {
        Projectile.width = 10;
        Projectile.height = 10;
        Projectile.friendly = true;
        Projectile.DamageType = DamageClass.Magic;
        Projectile.aiStyle = -1;
        Projectile.penetrate = 1;
        Projectile.tileCollide = true;
        Projectile.timeLeft = 120;
    }

    public override void AI()
    {
        Projectile.velocity.Y = Math.Min(8f, Projectile.velocity.Y + 0.2f);
    }
}
```

Point the firing item's `Item.shoot` at `ModContent.ProjectileType<ArcBolt>()`. For example, add a staff in the same namespace.

```csharp
using Terraria.ID;
using Terraria.ModLoader;

namespace MyMod;

public sealed class ArcStaff : ModItem
{
    public override string Texture =>
        $"Terraria/Images/Item_{ItemID.SapphireStaff}";

    public override void SetDefaults()
    {
        Item.DefaultToMagicWeapon(ModContent.ProjectileType<ArcBolt>(), 24, 8f);
        Item.SetWeaponValues(20, 2f);
        Item.mana = 5;
        Item.width = 40;
        Item.height = 40;
        Item.UseSound = SoundID.Item20;
    }
}
```

When reusing vanilla behavior, call `Projectile.CloneDefaults(ProjectileID.SomeType)` before your overrides. Set `AIType` to that ID when the vanilla AI checks the projectile type. Check type-specific sets, frames and side effects separately. Cloning defaults leaves the new projectile's ID in place.

## Set the facing direction

The default projectile drawing code flips the texture
horizontally when `Projectile.spriteDirection` is -1.

Example: the original sprite faces right.

```csharp
Projectile.spriteDirection = Projectile.direction;
```

Example: the original sprite faces left.

```csharp
Projectile.spriteDirection = -Projectile.direction;
```

For a rotating projectile, check the original orientation
and the rotation applied by the AI.

For custom drawing, select the flip and rotation origin
for the actual sprite.

## Align a grounded projectile

For a pet or minion that walks on the ground,
check a standing frame with `on_ground`.

Use the visible foot position to calculate the offset.
For default drawing at scale 1 without rotation:

```text
footY = frameHeight - bottomMargin
DrawOriginOffsetY = Projectile.height - footY
```

Example: a 40-pixel frame has 2 transparent pixels
below the feet. The projectile hitbox is 28 pixels high.

```csharp
DrawOriginOffsetY = Projectile.height - (40 - 2);
```

Keep the same ground anchor throughout the walk cycle.

For custom drawing, align the sprite's feet with
`Projectile.Bottom` and choose the rotation origin
separately.

## Choose a hook

| Hook | Use |
| --- | --- |
| `ModItem.ModifyShootStats()` | Adjust the position, velocity, type, damage or knockback of the standard shot |
| `ModItem.Shoot()` | Spawn extra shots or replace the standard shot. Return `false` if you already spawned the replacement |
| `OnSpawn()` | Initialize from the spawn source on the side that creates the projectile |
| `AI()` | Update movement, targeting and timers. Check `extraUpdates` before treating each AI update as a tick |
| `OnTileCollide()` | Handle terrain collision. Return `false` to suppress the usual collision result and use `oldVelocity` when calculating a bounce |
| `Colliding()` | Use a different shape for entity hits. Return `null` for the default hit test |
| `ModifyHitNPC()` | Change a hit's damage or knockback before it resolves |
| `OnHitNPC()` | Apply a consequence after a hit, such as a debuff |
| `OnKill()` | Run expiration effects. Check whether the result needs a single owner or client-only visuals |

For a projectile that can hit the same NPC again, check penetration and the chosen NPC immunity fields. Use `usesLocalNPCImmunity` with `localNPCHitCooldown` for a cooldown per projectile and NPC. Use `usesIDStaticNPCImmunity` with `idStaticNPCHitCooldown` for a cooldown shared by projectiles of the same type.

## Guide a projectile

In GuideBolt, steer toward the nearest eligible enemy within 320 pixels. Use a custom AI style. This example permits targets behind walls.

Inspection examples for the hook and its callers.

`inspect_game_api`

```json
{"action":"members","target":"Terraria.ModLoader.ModProjectile"}
```

`inspect_game_code`

```json
{"action":"search","target":"ProjectileLoader.ProjectileAI(","context":1,"limit":3}
```

C# example.

```csharp
public override void AI()
{
    NPC nearest = null;
    float range = 320f;
    foreach (NPC npc in Main.ActiveNPCs)
    {
        if (!npc.CanBeChasedBy(Projectile))
            continue;
        float distance = Projectile.Distance(npc.Center);
        if (distance < range)
        {
            nearest = npc;
            range = distance;
        }
    }
    if (nearest != null && range > 0f)
        Projectile.velocity = Vector2.Lerp(Projectile.velocity,
            Projectile.DirectionTo(nearest.Center) * 8f, 0.1f);
}
```

Optional [test example](../../../reference/effect-tests/projectile/homing.cs). Change the range or turn rate. Include a target the projectile must ignore.

## Modify an existing projectile

Filter `GlobalProjectile` with `AppliesToEntity()`. For example, change the damage of vanilla Diamond Bolt hits without editing its firing item.

```csharp
using Terraria;
using Terraria.ID;
using Terraria.ModLoader;

public sealed class DiamondBoltDamage : GlobalProjectile
{
    public override bool AppliesToEntity(Projectile entity, bool lateInstantiation)
    {
        return entity.type == ProjectileID.DiamondBolt;
    }

    public override void ModifyHitNPC(
        Projectile projectile, NPC target, ref NPC.HitModifiers modifiers)
    {
        modifiers.FinalDamage *= 1.15f;
    }
}
```

The change applies to shots from every source that creates this projectile type. If a global needs mutable fields for an individual projectile, override `InstancePerEntity` to return `true`.

## Handle ownership and synchronization

Check the caller of each hook. Follow [multiplayer](../multiplayer/SKILL.md) for changes that affect other players.

If a player-owned projectile spawns another projectile, have its owner perform the spawn once. Check `Projectile.owner == Main.myPlayer` on the player-owned path. For an NPC-owned projectile, perform the spawn on the server or in single-player. Pass the source to `Projectile.NewProjectile()`. Use the firing hook's supplied source or the parent projectile's `GetSource_FromThis()`, as appropriate.

Use available `Projectile.ai` slots for small values other clients need. Check which slots the vanilla AI already uses. `Projectile.localAI` is local to the process. If custom synchronized state lives outside `ai`, pair `SendExtraAI()` with `ReceiveExtraAI()`. Set `Projectile.netUpdate` on the controlling side when networked state changes and peers need the new value. Keep graphics and sound playback on clients.

## Optional tests

The [projectile example](../../../reference/effect-tests/projectile.cs)
checks the firing item's projectile type, defaults and AI results.

See the [headless effect runner](../../../tools/headless-test/README.md#test-gameplay-effects).

Use the game client to check motion, terrain collision, hits and removal. For multiplayer spawns, check that each shot appears once on both clients.

For a bolt that can hit three targets, check its initial penetration count.

```csharp
if (bolt.penetrate != 3) throw new Exception("Expected three hits.");
```
