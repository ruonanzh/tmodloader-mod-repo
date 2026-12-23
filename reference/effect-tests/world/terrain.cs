using System;
using Terraria;
using Terraria.ID;
using Terraria.ModLoader;

namespace LabEffect;

// Example for a mod that adds a stone platform below spawn.
public sealed class TerrainTest : IWorldTest
{
    public object Run(Mod target, bool reloaded)
    {
        int y = Main.spawnTileY + 10;
        int stones = 0;
        for (int x = Main.spawnTileX - 20; x <= Main.spawnTileX + 20; x++)
        {
            var tile = Main.tile[x, y];
            if (tile.HasTile && tile.TileType == TileID.Stone) stones++;
        }
        if (target != null && stones != 41)
            throw new Exception($"Expected 41 stone tiles, got {stones}.");
        return new { reloaded, y, stones };
    }
}
