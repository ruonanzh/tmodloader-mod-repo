#nullable enable
using System;
using Terraria;
using Terraria.ModLoader;
using Microsoft.Xna.Framework;
using Terraria.DataStructures;
using Terraria.ID;

namespace LabEffect;

// Example only. Adapt the content names and checks to the requested behavior.
public sealed class FishingTest : IEffectTest
{
    public object Run(Mod? target)
    {
        if (target == null)
            throw new Exception("Load the example mod first.");

        var hook = target.Find<ModPlayer>("LakeFishing");
        int Catch(bool honey, bool lava, int enemy)
        {
            int item = ItemID.Bass, npc = enemy;
            var sonar = new AdvancedPopupRequest();
            var position = Vector2.Zero;
            hook.CatchFish(new FishingAttempt { inHoney = honey, inLava = lava },
                ref item, ref npc, ref sonar, ref position);
            if (npc != enemy)
                throw new Exception("Changed the enemy encounter.");
            return item;
        }
        int water = Catch(false, false, 0);
        if (water != ItemID.Trout || Catch(true, false, 0) != ItemID.Bass ||
            Catch(false, true, 0) != ItemID.Bass || Catch(false, false, 1) != ItemID.Bass)
            throw new Exception("Expected a replacement only in water without an enemy.");
        return new { water };
    }
}
