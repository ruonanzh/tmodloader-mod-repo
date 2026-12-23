using System;
using Terraria;
using Terraria.ModLoader;

namespace LabEffect;

public sealed class ConsumableTest : IEffectTest
{
    public object Run(Mod target)
    {
        var player = new Player { whoAmI = Main.myPlayer };
        Main.player[Main.myPlayer] = player;
        player.ResetEffects();
        var potion = new Item(target.Find<ModItem>("GaleTonic").Type, 2);
        int buff = target.Find<ModBuff>("Gale").Type;
        player.inventory[0] = potion;
        float before = player.moveSpeed;
        player.QuickBuff();
        int index = player.FindBuffIndex(buff);
        if (index < 0) throw new Exception("Gale was not applied.");
        int ticks = player.buffTime[index];
        int left = player.inventory[0].stack;
        player.UpdateBuffs(player.whoAmI);
        PlayerLoader.PostUpdateBuffs(player);
        float after = player.moveSpeed;
        if (left != 1 || ticks != 10 * 60 * 60 || !(Math.Abs(after - before - 0.5f) < 0.001f))
            throw new Exception($"Expected 1 left, 36000 ticks and +0.5 speed. Got {left}, {ticks}, {after - before}.");
        return new { before, after, ticks, left };
    }
}
