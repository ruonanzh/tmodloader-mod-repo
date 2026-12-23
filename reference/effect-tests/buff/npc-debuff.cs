using System;
using Terraria;
using Terraria.ID;
using Terraria.ModLoader;

namespace LabEffect;

public sealed class NpcDebuffTest : IEffectTest
{
    public object Run(Mod target)
    {
        var sword = new Item(target.Find<ModItem>("VenomBlade").Type);
        var player = new Player();
        int Hit(bool immune)
        {
            var npc = new NPC();
            npc.SetDefaults(NPCID.Zombie);
            npc.buffImmune[BuffID.Poisoned] = immune;
            ItemLoader.OnHitNPC(sword, player, npc, default, 10);
            int index = npc.FindBuffIndex(BuffID.Poisoned);
            if (index < 0) return 0;
            npc.buffTime[index] = 60;
            ItemLoader.OnHitNPC(sword, player, npc, default, 10);
            return npc.buffTime[index];
        }
        int refreshed = Hit(false);
        int immuneTicks = Hit(true);
        if (refreshed != 300 || immuneTicks != 0)
            throw new Exception($"Expected 300 and 0 poison ticks. Got {refreshed} and {immuneTicks}.");
        return new { refreshed, immuneTicks };
    }
}
