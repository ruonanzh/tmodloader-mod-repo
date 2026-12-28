---
name: boss
description: Create or modify Terraria boss encounters with tModLoader. Covers registration, summoning, phases, difficulty scaling, rewards, progression, despawn and multiplayer.
---

# Bosses

Use `ModNPC` to create a boss and `GlobalNPC` to change an existing boss.
See [NPCs](../npc/SKILL.md) for shared hooks and [projectile art](../2d-projectile/SKILL.md) for new projectile textures.

For a question, inspect the encounter and answer without creating a project.
For implementation, follow [mod-creator](../mod-creator/SKILL.md).

## Find the encounter

Search [bosses.tsv](../../../docs/game-data/bosses.tsv) for the boss and [npcs.tsv](../../../docs/game-data/npcs.tsv) for related types.
Inspect the spawn path, phase transitions and death events in game code.
For a multipart boss, identify which part determines victory, bears the life bar, and owns the reward and progression state.

## Create a boss

Set `NPC.boss` and register the map icon with `[AutoloadBossHead]`.
Set base stats in `SetDefaults()`.
Choose music and a boss bar if the encounter needs presentation beyond the game defaults.
Use `ApplyDifficultyAndPlayerScaling()` to tune Expert and Master stats after the game's difficulty adjustments.

For example, create a Gale Eye that flies toward its target.
It enters a faster phase at half health and retreats if it loses all living targets.
The example references the vanilla Demon Eye body and Eye of Cthulhu map icon.

```csharp
using Microsoft.Xna.Framework;
using Terraria;
using Terraria.GameContent.ItemDropRules;
using Terraria.ID;
using Terraria.ModLoader;

namespace MyMod.NPCs;

[AutoloadBossHead]
public sealed class GaleEye : ModNPC
{
    public override string Texture => $"Terraria/Images/NPC_{NPCID.DemonEye}";
    public override string BossHeadTexture => "Terraria/Images/NPC_Head_Boss_0";

    public override void SetStaticDefaults()
    {
        Main.npcFrameCount[Type] = Main.npcFrameCount[NPCID.DemonEye];
    }

    public override void SetDefaults()
    {
        NPC.width = 30;
        NPC.height = 32;
        NPC.lifeMax = 900;
        NPC.damage = 22;
        NPC.defense = 8;
        NPC.knockBackResist = 0f;
        NPC.boss = true;
        NPC.noGravity = true;
        NPC.noTileCollide = true;
        NPC.aiStyle = -1;
    }

    public override void AI()
    {
        bool authority = Main.netMode != NetmodeID.MultiplayerClient;
        if (authority && !NPC.HasValidTarget)
            NPC.TargetClosest(faceTarget: false);

        if (!NPC.HasValidTarget)
        {
            NPC.velocity.Y = -6f;
            if (authority)
                NPC.EncourageDespawn(30);
            return;
        }

        if (authority)
        {
            NPC.DiscourageDespawn(60);
            if (NPC.ai[0] == 0f && NPC.life <= NPC.lifeMax / 2)
            {
                NPC.ai[0] = 1f;
                NPC.netUpdate = true;
            }
        }

        Vector2 offset = Main.player[NPC.target].Center - NPC.Center;
        float speed = NPC.ai[0] == 1f ? 8f : 4f;
        Vector2 desired = offset.LengthSquared() > 0f
            ? Vector2.Normalize(offset) * speed
            : Vector2.Zero;
        NPC.velocity = Vector2.Lerp(NPC.velocity, desired, 0.125f);
    }

    public override void FindFrame(int frameHeight)
    {
        int frameCount = Main.npcFrameCount[Type];
        NPC.frameCounter = (NPC.frameCounter + 1) % (12 * frameCount);
        NPC.frame.Y = (int)(NPC.frameCounter / 12) * frameHeight;
    }

    public override void ModifyNPCLoot(NPCLoot npcLoot)
    {
        npcLoot.Add(ItemDropRule.Common(ItemID.Sapphire, 1, 3, 3));
    }
}
```

The modded type keeps its own name.
Use [localization](../localization/SKILL.md) for `Mods.MyMod.NPCs.GaleEye.DisplayName`.
For encounter art, check the [NPC animation](../2d-npc/SKILL.md)
and the [boss map head](../2d-icon/SKILL.md#npc-and-boss-map-heads) for each phase.

## Animate an encounter

Follow [NPC animation](../npc/SKILL.md#animate-a-custom-npc) for frame registration and selection.
For a grounded boss, check the bottom transparent margin and follow [Align a grounded NPC](../npc/SKILL.md#align-a-grounded-npc).
Use the encounter state and timer to select the action.
Keep projectile creation and damage in the AI.

Example: a frost dragon uses eight flight frames and eight casting frames.

| Action | Frames | Ticks per frame |
|---|---|---|
| Flight | 0–7 | 6 |
| Cast | 8–15 | 9 |

Register 16 frames in `SetStaticDefaults()`.

```csharp
public override void FindFrame(int frameHeight)
{
    int ticks = (int)NPC.ai[1];

    int frame = NPC.ai[0] == 1f
        ? 8 + System.Math.Min(ticks / 9, 7)
        : (ticks / 6) % 8;

    NPC.frame.Y = frame * frameHeight;
}
```

In this example, the casting action releases its projectile on local frame 5, at tick 45.

```csharp
if (NPC.ai[0] == 1f &&
    NPC.ai[1] == 45f &&
    Main.netMode != NetmodeID.MultiplayerClient)
{
    FireIceProjectile();
}
```

Implement `FireIceProjectile()` for the encounter.
Choose the release time from the selected animation.

For a flying boss, compare the torso across actions.
Check that the wings, tail and attack effects fit the drawing area.

## Choose how the encounter begins

Use a `ModItem` when the boss needs a summon item.
Use [items](../item/SKILL.md) for the item and `CanUseItem()` to check the user's conditions and show whether they can summon.
For a simple summon, set `NPCID.Sets.MPAllowedEnemies[Type]` in the boss's static defaults and use the standard `MessageID.SpawnBossUseLicenseStartEvent` request from the using client.
In single-player, use `NPC.SpawnOnPlayer()`.
The standard server request checks that the type is permitted and absent.
For conditions the server must enforce, use a mod request and repeat the relevant checks on the server before spawning.
Check duplicate summons, invalid conditions, and whether a consumable is spent only on a valid use.

For an event-triggered boss, use an authoritative world hook or NPC hook and check that the boss is absent before calling `NPC.NewNPC()` or `NPC.SpawnOnPlayer()`.
Choose the spawn source, location and target to match the encounter.
For a boss that appears through natural spawning, use `SpawnChance()` with the intended conditions.

## Handle phases, defeat and persistence

Advance the phase, choose random attacks, and create hostile projectiles or boss parts on the server or in single-player.
Keep phase values in `NPC.ai` when possible.
Set `NPC.netUpdate` on transitions, and use `SendExtraAI()` and `ReceiveExtraAI()` for additional client state.
Keep movement and presentation consistent with the synchronized phase.
See [multiplayer](../multiplayer/SKILL.md).

Use `CheckDead()` when reaching zero health should start a final phase.
Restore the necessary life and state before returning false.
Use `ModifyNPCLoot()` for rewards and separate any normal drops from Expert or Master rules.
Assign the final loot and progression changes to the controlling entity so they happen once.
Keep defeated, despawned and aborted fights distinct.
Clear or despawn dependent parts when the encounter ends.

If the encounter unlocks lasting content, set a per-world flag in `OnKill()` on the controlling NPC.
Use `ModSystem.ClearWorld()`, `SaveWorldData()` and `LoadWorldData()` to reset and persist the flag.
Synchronize it with `ModSystem.NetSend()` and `NetReceive()`. Request world-data synchronization when the server changes it.

## Change the attack in a later phase

For a periodic charge, add this code after the velocity update in GaleEye.AI. The server or single-player game starts each charge.

Inspection examples for the hook and its callers.

`inspect_game_api`

```json
{"action":"members","target":"Terraria.ModLoader.ModNPC"}
```

`inspect_game_code`

```json
{"action":"search","target":"NPCLoader.NPCAI(","context":1,"limit":3}
```

C# example.

```csharp
if (authority && NPC.ai[0] == 1f && ++NPC.ai[1] >= 60f)
{
    NPC.ai[1] = 0f;
    NPC.velocity = offset.SafeNormalize(Vector2.UnitX) * 12f;
    NPC.netUpdate = true;
}
```

Adapt the [example test](../../../reference/effect-tests/boss/phase.cs) to the request. Check both sides of the health threshold and the first attack tick.

## Modify an existing boss

Scope `GlobalNPC` to the intended type and check whether the effect applies to a phase or a separate NPC.
Use `SetDefaults()` for base values, `ApplyDifficultyAndPlayerScaling()` for scaling adjustments, and `ModifyNPCLoot()` for drops.
Use AI hooks to add a specific action or change an existing transition after confirming its state fields.
Preserve the intended targeting, death events and loot when changing encounter behavior.

## Test a boss

Run `validate_mod` and follow [mod-creator](../mod-creator/SKILL.md).
Copy the [boss test](../../../reference/effect-tests/boss.cs) into the bound project's `.preview/tests/` and adapt it to the requested encounter.

```sh
node tools/headless-test/run.ts your_mods/gale_eye effect boss.cs
```

The example checks boss registration, the half-health boundary, speed, a client-side phase guard and the retreat callback.
Use a disposable world to verify summoning, targeting, encounter timing, movement and actual despawn.
Check loot and progression after a kill and after an aborted fight.
If the boss adds a progression flag, save and reopen the world.
Check phase visibility for two clients and for a player who joins during the fight.

For phase two at one third of 900 life, test 301 life first. Then check the transition at 300.

```csharp
Main.netMode = NetmodeID.Server;
npc.life = 300;
galeEye.AI();
if (npc.ai[0] != 1f) throw new Exception("Expected phase two.");
```
