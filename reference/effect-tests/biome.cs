#nullable enable
using System;
using Terraria;
using Terraria.ModLoader;

namespace LabEffect;

// Example only. Adapt the content names and checks to the requested behavior.
public sealed class BiomeTest : IEffectTest
{
    public object Run(Mod? target)
    {
        if (target == null)
            throw new Exception("Load the example mod first.");

        var biome = target.Find<ModBiome>("SnowCave");
        var player = new Player { ZoneSnow = true };
        bool surface = biome.IsBiomeActive(player);
        player.ZoneDirtLayerHeight = true;
        bool underground = biome.IsBiomeActive(player);
        player.ZoneSnow = false;
        bool outside = biome.IsBiomeActive(player);
        if (surface || !underground || outside)
            throw new Exception("Expected the biome only in underground snow.");
        return new { surface, underground, outside };
    }
}
