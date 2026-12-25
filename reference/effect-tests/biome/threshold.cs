#nullable enable
using System;
using Terraria;
using Terraria.ModLoader;

namespace LabEffect;

// Supply counts directly. Test the real world scan separately.
public sealed class ThresholdTest : IEffectTest
{
    public object Run(Mod? target)
    {
        var biome = target!.Find<ModBiome>("CrystalForest");
        var system = target.Find<ModSystem>("ForestCounts");
        int soil = target.Find<ModTile>("CrystalGrass").Type;
        var player = new Player();
        var counts = new int[TileLoader.TileCount];
        bool Active(int count)
        {
            counts[soil] = count;
            system.TileCountsAvailable(counts);
            return biome.IsBiomeActive(player);
        }
        bool below = Active(99), at = Active(100), back = Active(99);
        if (below || !at || back)
            throw new Exception("Expected the forest at 100 grass tiles, not at 99.");
        return new { below, at, back };
    }
}
