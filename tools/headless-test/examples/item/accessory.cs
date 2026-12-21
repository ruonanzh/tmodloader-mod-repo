using System;
using Terraria;
using Terraria.ModLoader;

namespace LabEffect;

public sealed class AccessoryTest : IEffectTest
{
    public object Run(Mod target)
    {
        var ring = new Item(target.Find<ModItem>("PowerRingAcc").Type);
        if (!ring.accessory) throw new Exception("Expected an accessory.");
        var player = new Player { whoAmI = Main.myPlayer };
        Main.player[Main.myPlayer] = player;
        player.ResetEffects();
        int defense = (int)player.statDefense;
        float[] Damage() => Array.ConvertAll(
            new DamageClass[] { DamageClass.Melee, DamageClass.Ranged, DamageClass.Magic, DamageClass.Summon },
            kind => player.GetTotalDamage(kind).ApplyTo(100));
        var before = Damage();
        ItemLoader.UpdateAccessory(ring, player, false);
        var equipped = Damage();
        if ((int)player.statDefense != defense) throw new Exception("Defense changed.");
        player.ResetEffects();
        var removed = Damage();
        for (int i = 0; i < before.Length; i++)
        {
            if (!(Math.Abs(equipped[i] - before[i] * 1.2f) < 0.001f &&
                  Math.Abs(removed[i] - before[i]) < 0.001f))
                throw new Exception($"Damage class {i}: {before[i]} -> {equipped[i]} -> {removed[i]}");
        }
        return new { before, equipped, removed, defense };
    }
}
