---
name: prefix
description: Create a prefix and control which items can roll it.
---

# Item prefixes

Select a category that matches the [item](../item/SKILL.md). Use `CanRoll` to narrow eligibility and `RollChance` for relative weight. Use `SetStats` for weapon modifiers or `ApplyAccessoryEffects` for equipped accessories.

## Inspection examples

Follow [game inspection](../game-inspector/SKILL.md) for open questions. Check prefix hooks and the reforge path.

Example for `inspect_game_api`.

```json
{"action":"members","target":"Terraria.ModLoader.ModPrefix"}
```

Example for `inspect_game_code`.

```json
{"action":"search","target":"PrefixLoader.Roll","context":1,"limit":3}
```

## C# example

In a ModPrefix, restrict a melee prefix to weapons with at least 20 base damage.

```csharp
public override PrefixCategory Category => PrefixCategory.Melee;
public override bool CanRoll(Item item) => item.damage >= 20;
public override void Apply(Item item) => item.crit += 3;
```

## Test the change

Adapt the [example test](../../../reference/effect-tests/prefix.cs) to the request. Check an eligible item and an excluded item. Verify the stat after reforging. A single random roll cannot prove eligibility.
