using System;
using Terraria;
using Terraria.ID;
using Terraria.ModLoader;

namespace LabEffect;

public sealed class WeaponTest : IEffectTest
{
    public object Run(Mod target)
    {
        var sword = new Item(target.Find<ModItem>("VenomBlade").Type);
        if (sword.damage != 30 || !sword.CountsAsClass(DamageClass.Melee))
            throw new Exception($"Expected a melee sword with 30 base damage. Got {sword.damage}.");
        var npc = new NPC();
        npc.SetDefaults(NPCID.Zombie);
        // Invoke the hit hook directly. This does not simulate collision or final damage.
        ItemLoader.OnHitNPC(sword, new Player(), npc, default, 10);
        int index = npc.FindBuffIndex(BuffID.Poisoned);
        int ticks = index < 0 ? 0 : npc.buffTime[index];
        if (ticks != 300) throw new Exception($"Expected 300 poison ticks. Got {ticks}.");
        return new { sword.damage, ticks };
    }
}
