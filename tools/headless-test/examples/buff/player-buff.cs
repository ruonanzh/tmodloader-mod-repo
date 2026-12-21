#nullable enable
using System;
using Terraria;
using Terraria.ID;
using Terraria.ModLoader;

namespace LabEffect;

public sealed class PlayerBuffTest : IEffectTest
{
    public object Run(Mod? target)
    {
        var player = new Player { whoAmI = Main.myPlayer };
        Main.player[Main.myPlayer] = player;
        player.ResetEffects();
        int before = (int)player.statDefense;
        player.AddBuff(BuffID.Ironskin, 60);
        player.AddBuff(BuffID.Ironskin, 300);
        int index = player.FindBuffIndex(BuffID.Ironskin);
        if (index < 0 || player.buffTime[index] != 300)
            throw new Exception("Ironskin did not refresh to 300 ticks.");
        player.UpdateBuffs(player.whoAmI);
        PlayerLoader.PostUpdateBuffs(player);
        int added = (int)player.statDefense - before;
        int expected = target == null ? 8 : 20;
        if (added != expected) throw new Exception($"Expected +{expected} defense. Got +{added}.");
        player.ClearBuff(BuffID.Ironskin);
        player.ResetEffects();
        player.UpdateBuffs(player.whoAmI);
        PlayerLoader.PostUpdateBuffs(player);
        int after = (int)player.statDefense;
        if (after != before) throw new Exception($"Defense stayed at {after} after removal.");
        return new { before, added, after };
    }
}
