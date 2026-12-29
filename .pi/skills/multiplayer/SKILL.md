---
name: multiplayer
description: 'Use when a tModLoader mod affects other players, shared game state or multiplayer behavior. Covers execution sides, ownership and network synchronization.'
---

# Multiplayer

Support single-player and multiplayer unless the player requests otherwise.

Use `inspect_game_api` and `inspect_game_code` to check where a hook runs and how the game synchronizes the same behavior.

## Choose the mod side

Set `side` in `build.txt` when necessary.

| Side | Use |
|---|---|
| Both | Default. Items, weapons, buffs, NPCs and other gameplay content. |
| Client | Local UI, textures, music and other client-only changes. |
| Server | Server-only behavior that requires no additional client content. |
| NoSync | Optional features that can work independently on each side. |

Keep the default for mods that add game content.

## Check where the hook runs

A hook can run on the local client, remote clients, the server or several of them.

Check the hook documentation and its callers before deciding where to run an action.

| Condition | Meaning |
|---|---|
| `Main.netMode == NetmodeID.SinglePlayer` | Single-player |
| `Main.netMode == NetmodeID.MultiplayerClient` | Multiplayer client |
| `Main.netMode == NetmodeID.Server` | Server |
| `Main.dedServ` | Dedicated server |

For example, `ModItem.UpdateAccessory` runs on clients and the server. `ModItem.OnHitNPC` runs on the client that hits the NPC.

Use the player supplied by the hook when applying an effect to that player.

```csharp
public override void UpdateAccessory(Player player, bool hideVisual)
{
    player.GetDamage(DamageClass.Generic) += 0.20f;
}
```

## Decide who performs the action

Run an action once on the side responsible for it.

- The server controls NPCs, bosses and shared world state.
- The owning player controls player-owned projectiles.
- The server controls NPC-owned projectiles.

For example, spawn an NPC in single-player or on the server.

```csharp
if (Main.netMode != NetmodeID.MultiplayerClient)
{
    NPC.NewNPC(source, x, y, NPCID.Zombie);
}
```

For a player-owned projectile, check its owner before creating another projectile from it.

```csharp
if (Projectile.owner == Main.myPlayer)
{
    // Create the additional projectile.
}
```

Make random decisions on the responsible side. Synchronize the result when other players need it.

## Reuse existing synchronization

Check whether the game already synchronizes the requested effect.

For example, a sword can apply the vanilla Poisoned debuff through `NPC.AddBuff`.

```csharp
public override void OnHitNPC(
    Player player,
    NPC target,
    NPC.HitInfo hit,
    int damageDone)
{
    target.AddBuff(BuffID.Poisoned, 5 * 60);
}
```

`NPC.AddBuff` already handles network synchronization with its default arguments.

Prefer existing game behavior when it covers the requested effect.

## Synchronize custom state

Identify which values other players need and when those values change.

| Custom state | Relevant APIs |
|---|---|
| Item data | `NetSend`, `NetReceive` |
| Player data | `SyncPlayer`, `CopyClientState`, `SendClientChanges` |
| NPC behavior | `NPC.netUpdate`, `SendExtraAI`, `ReceiveExtraAI` |
| Projectile behavior | `Projectile.netUpdate`, `SendExtraAI`, `ReceiveExtraAI` |
| World data | `ModSystem.NetSend`, `ModSystem.NetReceive` |
| Custom messages | `ModPacket`, `HandlePacket` |

For example, a sword with a custom kill counter may need to synchronize its counter when the item changes hands.

Check what a player receives when joining an existing world.

Saving data and synchronizing data are separate operations.

When a client requests a shared action, verify the sender, target and conditions on the server before applying it.

## Keep dedicated servers compatible

Dedicated servers have no local player or graphics device.

Keep graphics, UI, local input and sound playback on the client.

```csharp
if (!Main.dedServ)
{
    // Load client graphics.
}
```

Check the loading side before you look up a registered type.
For example, tModLoader registers `ModDust` only on clients.
Drawing, input and visible effects require a game client.

## Test multiplayer behavior

For approved multiplayer tests, choose checks that match the requested behavior.

- Player effects. Check the affected player and an unaffected player.
- Shared actions. Check that the action occurs once and other players receive the result.
- Custom state. Check changes during play and after another player joins.
- Persistent state. Check that the expected data survives saving and reloading.

Report which checks ran in single-player, on a dedicated server or with multiple clients.

If multiplayer behavior was not tested, say so.
