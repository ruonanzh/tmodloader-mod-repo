---
name: fishing
description: Change catches, bait behavior or fishing rewards.
---

# Fishing

Use `ModPlayer.CatchFish` for a catch. Read the fishing conditions from `FishingAttempt`. Change the result through the reference parameters. For bait use or Angler rewards, check `CanConsumeBait` or `AnglerQuestReward` instead.

## Inspection examples

Follow [game inspection](../game-inspector/SKILL.md) for open questions. Check CatchFish and how the bobber uses the result.

Example for `inspect_game_api`.

```json
{"action":"members","target":"Terraria.ModLoader.ModPlayer"}
```

Example for `inspect_game_code`.

```json
{"action":"search","target":"PlayerLoader.CatchFish(","context":1,"limit":3}
```

## C# example

In a ModPlayer, replace only a Bass caught in water. Leave enemy encounters unchanged.

```csharp
public override void CatchFish(Terraria.DataStructures.FishingAttempt attempt,
    ref int itemDrop, ref int npcSpawn, ref AdvancedPopupRequest sonar,
    ref Microsoft.Xna.Framework.Vector2 sonarPosition)
{
    if (!attempt.inLava && !attempt.inHoney && npcSpawn == 0 && itemDrop == ItemID.Bass)
        itemDrop = ItemID.Trout;
}
```

## Test the change

Adapt the [example test](../../../reference/effect-tests/fishing.cs) to the request. Change the catch and the liquid. Check a normal catch and an enemy encounter. Verify the reward in the client.
