#nullable enable
using System;
using Terraria;
using Terraria.ModLoader;
using Terraria.ID;

namespace LabEffect;

// Example only. Adapt the content names and checks to the requested behavior.
public sealed class PrefixTest : IEffectTest
{
    public object Run(Mod? target)
    {
        if (target == null)
            throw new Exception("Load the example mod first.");

        var prefix = target.Find<ModPrefix>("PreciseEdge");
        var sword = new Item(ItemID.WoodenSword);
        sword.damage = 19;
        if (prefix.CanRoll(sword))
            throw new Exception("The prefix accepts a weak sword.");
        sword.damage = 20;
        if (prefix.Category != PrefixCategory.Melee || !prefix.CanRoll(sword))
            throw new Exception("Expected eligibility at 20 damage.");
        int before = sword.crit;
        prefix.Apply(sword);
        if (sword.crit != before + 3)
            throw new Exception("Expected three extra critical strike points.");
        return new { before, after = sword.crit };
    }
}
