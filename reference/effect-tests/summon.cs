#nullable enable
using System;
using Terraria;
using Terraria.ModLoader;

namespace LabEffect;

// Example only. Adapt the content names and checks to the requested behavior.
public sealed class SummonTest : IEffectTest
{
    public object Run(Mod? target)
    {
        if (target == null)
            throw new Exception("Load the example mod first.");

        var pet = new Projectile();
        pet.SetDefaults(target.Find<ModProjectile>("FrostWisp").Type);
        if (!pet.minion || !pet.friendly || pet.DamageType != DamageClass.Summon || pet.minionSlots != 0.5f)
            throw new Exception("Expected a friendly half-slot minion with summon damage.");
        return new { pet.minion, pet.minionSlots };
    }
}
