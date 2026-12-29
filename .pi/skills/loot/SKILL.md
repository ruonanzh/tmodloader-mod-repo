---
name: loot
description: Add or change drops from NPCs, bosses, treasure bags and crates.
---

# Loot

Start with the source of the reward.

- For one enemy or [boss](../boss/SKILL.md), use `ModifyNPCLoot`. See [conditional drops](../npc/SKILL.md#add-conditional-loot).
- For a rule shared by enemies, check `GlobalNPC.ModifyGlobalLoot`.
- For a bag or crate, use `ModifyItemLoot`. For a new bag, also check `ModItem.CanRightClick`.

Register rules during loading. Evaluate changing conditions when the drop occurs.
To replace a reward, find the existing rule first. Adding a rule keeps the original reward.

Example: inspect the item hook and find where the game registers container loot.

`inspect_game_api`

```json
{"action":"search","target":"Terraria.ModLoader.GlobalItem.ModifyItemLoot","limit":3}
```

`inspect_game_code`

```json
{"action":"search","target":"ItemLoader.ModifyItemLoot(","context":2,"limit":3}
```

Example: give a Wooden Crate a 1 in 5 chance to contain one extra ruby.
In a `GlobalItem`, use `Terraria.GameContent.ItemDropRules`.

```csharp
public override void ModifyItemLoot(Item item, ItemLoot itemLoot)
{
    if (item.type == ItemID.WoodenCrate)
        itemLoot.Add(ItemDropRule.Common(ItemID.Ruby, 5));
}
```

For a boss reward, check the direct drop and the Expert treasure bag separately.
Look up `ItemDropRule.BossBag` and `MasterModeDropOnAllPlayers` for difficulty and per-player rewards.
