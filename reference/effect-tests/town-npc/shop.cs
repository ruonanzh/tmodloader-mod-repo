#nullable enable
using System;
using Terraria;
using Terraria.ModLoader;
using System.Collections.Generic;
using System.Linq;
using Terraria.DataStructures;
using Terraria.ID;

namespace LabEffect;

// Example. Adapt the setup and assertions to the requested effect.
public sealed class ShopTest : IEffectTest
{
    public object Run(Mod? target)
    {
        string name = NPCShopDatabase.GetShopName(NPCID.Merchant);
        if (!NPCShopDatabase.TryGetNPCShop(name, out var shop))
            throw new Exception($"Missing shop: {name}.");
        var merchant = new NPC();
        merchant.SetDefaults(NPCID.Merchant, new NPCSpawnParams { gameModeData = GameModeData.NormalMode });
        bool HasStock(bool defeated)
        {
            NPC.downedSlimeKing = defeated;
            var items = new List<Item>();
            shop.FillShop(items, merchant);
            return items.Any(item => item.type == ItemID.Amethyst);
        }

        bool old = NPC.downedSlimeKing;
        try
        {
            bool before = HasStock(false), after = HasStock(true);
            if (before || !after)
                throw new Exception("Expected Amethyst only after King Slime.");
            return new { before, after };
        }
        finally { NPC.downedSlimeKing = old; }
    }
}
