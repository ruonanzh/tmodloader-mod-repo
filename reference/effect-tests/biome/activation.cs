#nullable enable
using System;
using Terraria;
using Terraria.ModLoader;

namespace LabEffect;

// Example. Adapt the setup and assertions to the requested effect.
public sealed class ActivationTest : IEffectTest
{
    public object Run(Mod? target)
    {
        var biome = target!.Find<ModBiome>("SnowCave");
        var player = new Player { whoAmI = Main.myPlayer, ZoneSnow = true };
        Main.player[player.whoAmI] = player;
        bool Active(bool underground)
        {
            player.ZoneDirtLayerHeight = underground;
            LoaderManager.Get<BiomeLoader>().UpdateBiomes(player);
            return player.InModBiome(biome);
        }

        bool before = Active(false), inside = Active(true), after = Active(false);
        if (before || !inside || after)
            throw new Exception("Expected activation underground and removal at the surface.");
        return new { before, inside, after };
    }
}
