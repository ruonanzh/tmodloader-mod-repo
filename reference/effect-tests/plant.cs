#nullable enable
using System;
using Terraria;
using Terraria.ID;
using Terraria.ModLoader;
using Terraria.ObjectData;

namespace LabEffect;

// Adapt the soil, footprint and expected harvest to the player's request.
public sealed class PlantTest : IEffectTest
{
    public object Run(Mod? target)
    {
        int flower = target!.Find<ModTile>("CrystalBloom").Type;
        int soil = target.Find<ModTile>("CrystalGrass").Type;
        var data = TileObjectData.GetTileData(flower, 0);
        if (data == null || data.Width != 1 || data.Height != 1 ||
            data.CoordinateHeights[0] != 20 || Array.IndexOf(data.AnchorValidTiles, soil) < 0)
            throw new Exception("Check the flower footprint, sprite height and soil.");
        int drop = TileLoader.GetItemDropFromTypeAndStyle(flower);
        if (drop != ItemID.Amethyst || !TileID.Sets.SwaysInWindBasic[flower])
            throw new Exception("Check the registered drop and wind setting.");
        return new { flower, soil, drop };
    }
}
