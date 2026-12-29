#nullable enable
using System;
using System.Linq;
using Terraria;
using Terraria.GameContent.ItemDropRules;
using Terraria.ID;
using Terraria.ModLoader;

namespace LabEffect;

// Example: adapt the container, reward and chance to the requested change.
public sealed class LootTest : IEffectTest
{
    public object Run(Mod? target)
    {
        var rules = Main.ItemDropsDB.GetRulesForItemID(ItemID.WoodenCrate);
        int count = rules.OfType<CommonDrop>().Count(rule =>
            rule.itemId == ItemID.Ruby && rule.chanceNumerator == 1 && rule.chanceDenominator == 5);
        int expected = target == null ? 0 : 1;
        if (count != expected)
            throw new Exception($"Expected {expected} direct ruby rules at 1 in 5. Found {count}.");
        return new { count };
    }
}
