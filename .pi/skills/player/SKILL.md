---
name: player
description: Create or change Terraria player effects with tModLoader. Covers ModPlayer hooks, stats, equipment flags, timers, death, saved character data and multiplayer state.
---

# Player effects

Use `ModPlayer` when the effect belongs to a player across several hooks or updates. For an effect confined to one equipped item or active buff, start with [items](../item/SKILL.md) or [buffs](../buff/SKILL.md).

For a question about a vanilla stat or ability, use `inspect_game_api` and `inspect_game_code` to find where the game resets, adds and consumes the value. For implementation, follow [mod-creator](../mod-creator/SKILL.md). Identify who should gain the effect and what ends it.

## Choose the state lifetime

| State | Where to manage it |
| --- | --- |
| Equipment and buff flags | Clear them in `ResetEffects()`. Have the equipment or buff set them during its updates |
| Temporary cooldowns and counters | Change them in the relevant event hook or advance them in `PreUpdate()`. Clear them when their lifetime ends |
| State that expires on death | Clear it in `UpdateDead()`. Dead player updates use this hook in place of `ResetEffects()` |
| Character progress | Set a default for new characters and round-trip it through `SaveData()` and `LoadData()` |
| Local input | See [UI and keybinds](../ui/SKILL.md) |

Keep state on the `ModPlayer` instance so each player has their own value. Retrieve it with `player.GetModPlayer<T>()` using the player from the hook. Use `Main.LocalPlayer` only for client-side behavior that belongs to the local player.

## Apply an equipment-dependent effect

For example, equip a Guard Charm to add six defense. A per-player flag lets the bonus be applied once even if more than one source sets it.

```csharp
using Terraria;
using Terraria.ID;
using Terraria.ModLoader;

namespace MyMod;

public sealed class GuardPlayer : ModPlayer
{
    internal bool GuardEquipped;

    public override void ResetEffects() => GuardEquipped = false;

    public override void UpdateDead() => GuardEquipped = false;

    public override void PostUpdateEquips()
    {
        if (GuardEquipped)
            Player.statDefense += 6;
    }
}

public sealed class GuardCharm : ModItem
{
    public override string Texture =>
        $"Terraria/Images/Item_{ItemID.Shackle}";

    public override void SetDefaults()
    {
        Item.DefaultToAccessory();
    }

    public override void UpdateAccessory(Player player, bool hideVisual)
    {
        player.GetModPlayer<GuardPlayer>().GuardEquipped = true;
    }
}
```

Set the flag again on the next equipment update. If the item is removed, the reset makes the next update start without the effect.

## Change a stat or existing ability

Read the vanilla calculation and select a hook that runs at the right point. Keep the vanilla behavior for players outside the requested condition.

| Change | Hook or API |
| --- | --- |
| Maximum health or mana | `ModifyMaxStats()` with the returned `StatModifier` values. Preserve the normal Life Crystal, Life Fruit and Mana Crystal progress |
| Defense and damage after equipment | `PostUpdateEquips()`. For damage, use `Player.GetDamage(DamageClass)` and choose additive or multiplicative stacking deliberately |
| Run speed or acceleration | `PostUpdateRunSpeeds()`. Check which vanilla fields a mount or accessory changes |
| Life regeneration | `UpdateLifeRegen()` or `UpdateBadLifeRegen()` according to the effect. Check how Terraria converts regeneration points to health |
| Effects on a combat event | Use the matching hit or hurt hook. Check its execution side before spawning anything or changing shared state |

Apply continuous bonuses to values rebuilt by the game each update. For one-time actions, choose a hook that runs when the player uses an item, lands a hit or triggers the relevant event. For a change limited to an existing item, filter a `GlobalItem` by type and use the appropriate item hook.

## Test a temporary effect

In a ModPlayer, give a wet player four defense. For riding effects, see [mounts](../mount/SKILL.md). For adjustable values, see [settings](../config/SKILL.md).

C# example.

```csharp
public override void PostUpdateEquips()
{
    if (Player.wet)
        Player.statDefense += 4;
}
```

Adapt the [example test](../../../reference/effect-tests/player/state.cs) to the request. Set the condition before the update. Repeat the update and then remove the condition.

## Save and synchronize custom values

Use `SaveData(TagCompound tag)` and `LoadData(TagCompound tag)` for values that should persist on a character. Use stable keys and a deliberate default for missing keys. Test loading characters saved before the feature existed. Keep temporary equipment flags out of character data. If a value belongs to the world, use `ModSystem` world data hooks.

Follow [multiplayer](../multiplayer/SKILL.md). A bonus derived from equipment can be computed where that equipment update runs. If another player or the server needs custom state, use `SyncPlayer()` for joining players and `CopyClientState()` with `SendClientChanges()` to detect relevant local changes. Send the required data with a `ModPacket` and apply it in `HandlePacket()`. For shared effects, validate requests and apply the accepted change on the server. Save hooks deal with disk state. Network hooks deal with joined players.

## Test a player effect

Run `validate_mod` and follow [mod-creator](../mod-creator/SKILL.md). Adapt the [player effect test](../../../reference/effect-tests/player.cs). Copy it to the bound project's `.preview/tests/` and use the [headless effect runner](../../../tools/headless-test/README.md#test-gameplay-effects).

The example invokes the equipment and player hooks for two synthetic players. It checks the bonus, the unaffected player, removal and re-equipping. In game, equip and remove the item on a disposable character. Check death and respawn if either changes the effect. When persisting data, reload a disposable character in a fresh process. For synchronized effects, compare two clients and check a player joining after the state changes. Report the callback, save and multiplayer checks that actually ran.

For a charm that adds six defense, compare the same player before and after equipping it.

```csharp
if (equipped - before != 6) throw new Exception("Expected +6 defense.");
```
