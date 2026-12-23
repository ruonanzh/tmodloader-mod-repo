#nullable enable
using System;
using Terraria;
using Terraria.ModLoader;
using Terraria.ID;

namespace LabEffect;

// Example. Adapt the setup and assertions to the requested effect.
public sealed class ArmorSetTest : IEffectTest
{
    public object Run(Mod? target)
    {
        var player = new Player();
        var head = new Item(target!.Find<ModItem>("ScoutHelm").Type);
        var body = new Item(ItemID.CopperChainmail);
        var legs = new Item(ItemID.CopperGreaves);
        int Defense(Item chest)
        {
            player.ResetEffects();
            ItemLoader.UpdateArmorSet(player, head, chest, legs);
            return (int)player.statDefense;
        }

        int partial = Defense(new Item());
        int full = Defense(body);
        int changed = Defense(new Item(ItemID.TinChainmail));
        if (full != partial + 3 || changed != partial)
            throw new Exception("Only the complete copper set should give three defense.");
        return new { partial, full, changed };
    }
}
