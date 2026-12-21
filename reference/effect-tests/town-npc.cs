#nullable enable
using System;
using System.Collections.Generic;
using System.Linq;
using Terraria;
using Terraria.DataStructures;
using Terraria.ID;
using Terraria.ModLoader;

namespace LabEffect;

public sealed class TownNpcTest : IEffectTest
{
    public object Run(Mod? target)
    {
        if (target is null)
            throw new InvalidOperationException("Load the mod containing CaveSupplier.");

        int type = target.Find<ModNPC>("CaveSupplier").Type;
        var npc = new NPC();
        npc.SetDefaults(type, new NPCSpawnParams { gameModeData = GameModeData.NormalMode });
        var supplier = npc.ModNPC;
        int headIndex = NPC.TypeToDefaultHeadIndex(type);
        if (supplier is null || !npc.townNPC || !npc.friendly || npc.aiStyle != NPCAIStyleID.Passive
            || supplier.TownNPCStayingHomeless || headIndex <= 0)
            throw new Exception("Expected a friendly passive town NPC with a housing head.");

        string shopButton = "";
        string secondButton = "";
        supplier.SetChatButtons(ref shopButton, ref secondButton);
        string shopName = null!;
        supplier.OnChatButtonClicked(false, ref shopName);
        if (shopName is not null)
            throw new Exception("The second button should leave the supply shop closed.");

        supplier.OnChatButtonClicked(true, ref shopName);
        if (string.IsNullOrWhiteSpace(shopButton) || shopName != "Supplies")
            throw new Exception("The first button should open the Supplies shop.");
        string fullShopName = NPCShopDatabase.GetShopName(type, shopName);
        if (!NPCShopDatabase.TryGetNPCShop(fullShopName, out var shop))
            throw new Exception($"Expected a registered shop named {fullShopName}.");

        bool wasDowned = NPC.downedBoss1;
        bool wasDay = Main.dayTime;
        try
        {
            NPC.downedBoss1 = false;
            bool before = supplier.CanTownNPCSpawn(0);
            NPC.downedBoss1 = true;
            bool after = supplier.CanTownNPCSpawn(0);
            if (before || !after)
                throw new Exception("Cave Supplier eligibility should unlock after the Eye of Cthulhu.");

            Main.dayTime = true;
            var day = new List<Item>();
            shop.FillShop(day, npc);
            Main.dayTime = false;
            var night = new List<Item>();
            shop.FillShop(night, npc);

            int dayTorches = day.Count(item => item.type == ItemID.Torch);
            int nightTorches = night.Count(item => item.type == ItemID.Torch);
            int dayGlowsticks = day.Count(item => item.type == ItemID.Glowstick);
            int nightGlowsticks = night.Count(item => item.type == ItemID.Glowstick);
            if (dayTorches != 1 || nightTorches != 1 || dayGlowsticks != 0 || nightGlowsticks != 1)
                throw new Exception($"Unexpected stock. Torch day/night {dayTorches}/{nightTorches}, Glowstick day/night {dayGlowsticks}/{nightGlowsticks}.");

            return new { headIndex, fullShopName, before, after, dayTorches, nightTorches, dayGlowsticks, nightGlowsticks };
        }
        finally
        {
            NPC.downedBoss1 = wasDowned;
            Main.dayTime = wasDay;
        }
    }
}
