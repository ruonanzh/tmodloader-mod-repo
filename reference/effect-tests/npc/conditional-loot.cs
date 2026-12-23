#nullable enable
using System;
using Terraria;
using Terraria.ModLoader;
using System.Linq;
using Terraria.ID;
using Terraria.GameContent.ItemDropRules;

namespace LabEffect;

// Example. Adapt the setup and assertions to the requested effect.
public sealed class ConditionalLootTest : IEffectTest
{
    public object Run(Mod? target)
    {
        var rule = Main.ItemDropsDB.GetRulesForNPCID(NPCID.Zombie, false)
            .OfType<ItemDropWithConditionRule>()
            .Single(r => r.itemId == ItemID.Amethyst);
        bool original = Main.hardMode;
        try
        {
            Main.hardMode = false;
            bool before = rule.CanDrop(default);
            Main.hardMode = true;
            bool after = rule.CanDrop(default);
            if (before || !after || rule.chanceNumerator != 1 || rule.chanceDenominator != 8)
                throw new Exception("Expected a one-in-eight chance only in Hardmode.");
            return new { before, after, rule.chanceDenominator };
        }
        finally { Main.hardMode = original; }
    }
}
