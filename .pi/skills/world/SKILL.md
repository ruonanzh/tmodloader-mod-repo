---
name: world
description: Create or modify Terraria world events and shared progression with tModLoader. Covers runtime hooks, per-world state, save and reload, and server synchronization.
---

# World events and state

Use `ModSystem` for state shared by everyone in a world.
Use `ModPlayer` when each character needs independent progress.
Use [world generation](../world-generation/SKILL.md) for changes to terrain during world creation or the initial Hardmode conversion.

For local regions and scene effects, see [biomes](../biome/SKILL.md).

## Choose the runtime hook

Use the event that already signals the requested change. For example, use `GlobalNPC.OnKill()` to update world progress when a particular enemy dies.
For a custom event, define the conditions that start and stop it and the behavior while active.
Keep a flag or phase for a transition that should occur once.
If a requested change affects a vanilla event, inspect its start, update, end and sync code before choosing a hook.

| Need | Hook |
| --- | --- |
| React to a dawn or dusk transition | `ModSystem.PreUpdateTime()` or `PostUpdateTime()`, with an authority check for shared changes |
| Advance a shared world event | `ModSystem.PreUpdateWorld()` or `PostUpdateWorld()` |
| Change natural spawns for the event | `GlobalNPC.EditSpawnPool()` or `EditSpawnRate()` |
| Reset state before generation or loading | `ModSystem.ClearWorld()` |
| Initialize state before reading saved values | `ModSystem.OnWorldLoad()` |
| Migrate data after the saved world has loaded | `ModSystem.PostWorldLoad()` |
| Release temporary resources on exit | `ModSystem.OnWorldUnload()` |

The world update hooks run on the server or in single-player.
Time update hooks can also run on clients.
If the event affects spawning, gate the spawn changes by the active phase and the supplied spawn context.
Check start, active and end conditions in the same world, including repeated updates when the conditions remain true.

## Run a temporary event

This example raises the enemy limit on rainy nights. The server or single-player game controls natural spawns. Recompute the event from current conditions.

Inspection examples for the hook and its callers.

`inspect_game_api`

```json
{"action":"members","target":"Terraria.ModLoader.ModSystem"}
```

`inspect_game_code`

```json
{"action":"search","target":"SystemLoader.PostUpdateWorld(","context":1,"limit":3}
```

C# example.

```csharp
public sealed class RainWatch : ModSystem
{
    public bool Active { get; private set; }
    public override void PostUpdateWorld() => Active = !Main.dayTime && Main.raining;
    public override void ClearWorld() => Active = false;
}

public sealed class RainSpawns : GlobalNPC
{
    public override void EditSpawnRate(Player player, ref int spawnRate, ref int maxSpawns)
    {
        if (ModContent.GetInstance<RainWatch>().Active)
            maxSpawns += 2;
    }
}
```

Adapt the [example test](../../../reference/effect-tests/world/event.cs) to the request. Check the start, an active update and the end. Test natural spawning separately.

## Persist a world milestone

This example unlocks a world milestone after three kills of the standard Demon Eye.
Other gameplay code can query `MilestoneReached` when deciding whether to enable a feature.
The counter has a default of zero for new worlds and older saves without the key.

```csharp
using System;
using System.IO;
using Terraria;
using Terraria.ID;
using Terraria.ModLoader;
using Terraria.ModLoader.IO;

namespace MyMod.Worlds;

public sealed class NightWatchSystem : ModSystem
{
    private const string ProgressKey = "DemonEyesDefeated";
    private const int RequiredKills = 3;
    private int demonEyesDefeated;

    public bool MilestoneReached => demonEyesDefeated == RequiredKills;

    public override void ClearWorld() => demonEyesDefeated = 0;

    public void RecordDemonEyeKill()
    {
        if (Main.netMode == NetmodeID.MultiplayerClient || MilestoneReached)
            return;

        demonEyesDefeated++;
        if (Main.netMode == NetmodeID.Server)
            NetMessage.SendData(MessageID.WorldData);
    }

    public override void SaveWorldData(TagCompound tag)
    {
        if (demonEyesDefeated > 0)
            tag[ProgressKey] = demonEyesDefeated;
    }

    public override void LoadWorldData(TagCompound tag)
    {
        demonEyesDefeated = Math.Clamp(tag.GetInt(ProgressKey), 0, RequiredKills);
    }

    public override void NetSend(BinaryWriter writer) => writer.Write(demonEyesDefeated);

    public override void NetReceive(BinaryReader reader)
    {
        demonEyesDefeated = Math.Clamp(reader.ReadInt32(), 0, RequiredKills);
    }
}

public sealed class NightWatchKills : GlobalNPC
{
    public override void OnKill(NPC npc)
    {
        if (npc.netID == NPCID.DemonEye)
            ModContent.GetInstance<NightWatchSystem>().RecordDemonEyeKill();
    }
}
```

Choose stable save keys and define defaults for missing fields.
If you change a stored value's type or meaning, add a version or read the old key and migrate it.
Save state that needs to survive a reload. Rebuild temporary references when a world opens.

## Synchronize event state

Make shared decisions on the server or in single-player. Run visuals and local input on clients.
Pair `NetSend()` and `NetReceive()` with matching field order and types.
These hooks travel with `MessageID.WorldData`, which the server also sends when a player joins.
Send world data when infrequent shared state changes must appear immediately, as in the milestone example.
For frequent or targeted changes, use a focused [multiplayer message](../multiplayer/SKILL.md#synchronize-custom-state).
Validate any client request on the server before accepting it.
The lifecycle and sync behavior above was checked against tModLoader build `27054496` in `ModSystem`, `WorldIO` and `WorldGen`.

## Test a world effect

Run `validate_mod` and follow [mod-creator](../mod-creator/SKILL.md) for testing and delivery.
Adapt the [world effect test](../../../reference/effect-tests/world/state.cs) to check the trigger, limits, lifecycle reset, save data and network payload.
The test calls hooks before a world opens and passes data through an in-memory tag and stream.

In an isolated world, trigger the event and check the desired effect, an unmet condition and the end or reset behavior.
Save and reopen that world to check the mod's data. Open another world without the milestone to check that its progress starts at the expected default.
Compare the fresh and reloaded world snapshots. Check custom mod state separately.
Adapt the [persistence test](../../../reference/effect-tests/world/persistence.cs) to trigger the requested change and check the mod's state after reload.
For multiplayer, confirm current clients and a player joining after the transition receive the same state and that the trigger applies once.
Report which checks used a loaded world or connected clients.

For a milestone that unlocks Hardmode, check the flag after reopening the test world.

```csharp
if (reloaded && !Main.hardMode)
    throw new Exception("Hardmode did not persist.");
```
