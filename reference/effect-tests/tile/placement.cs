#nullable enable
using System;
using Terraria;
using Terraria.ModLoader;
using Terraria.DataStructures;
using Terraria.ID;
using Terraria.ObjectData;

namespace LabEffect;

// Example. Adapt the setup and assertions to the requested effect.
public sealed class PlacementTest : IWorldTest
{
    public object Run(Mod? target, bool reloaded)
    {
        int type = target!.Find<ModTile>("TrailWorkbench").Type;
        var data = TileObjectData.GetTileData(type, 0);
        int x = Main.spawnTileX + 20, y = Main.spawnTileY - 6;
        if (!reloaded)
        {
            for (int i = x; i < x + data.Width; i++)
            {
                for (int j = y; j <= y + data.Height; j++)
                    WorldGen.KillTile(i, j, noItem: true);
                WorldGen.PlaceTile(i, y + data.Height, TileID.Dirt, mute: true, forced: true);
            }
            if (!WorldGen.PlaceObject(x + data.Origin.X, y + data.Origin.Y, type, mute: true))
                throw new Exception("Check the placement origin, space and anchors.");
            TileObjectData.CallPostPlacementPlayerHook(x, y, type, 0, 0, 0, default);
        }

        for (int i = x; i < x + data.Width; i++)
            for (int j = y; j < y + data.Height; j++)
                if (!Main.tile[i, j].HasTile || Main.tile[i, j].TileType != type)
                    throw new Exception($"Missing workbench cell at {i},{j}.");

        if (!TileEntity.ByPosition.TryGetValue(new Point16(x, y), out var entity)
            || entity.type != target.Find<ModTileEntity>("BenchCounter").Type)
            throw new Exception("Missing counter at the top-left cell.");
        return new { reloaded, x, y, data.Width, data.Height, entity.ID };
    }
}
