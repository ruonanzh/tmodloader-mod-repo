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

Check the owner before spawning a companion in [multiplayer](../multiplayer/SKILL.md). See [pet poses](../2d-projectile/SKILL.md) for animation.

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

## Test the change

Adapt the [example test](../../../reference/effect-tests/summon.cs) to the request. Change the expected slot cost. In the client, summon two companions and dismiss them. Check the owner and the slot count.
