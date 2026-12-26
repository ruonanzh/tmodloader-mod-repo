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
        var item = target!.Find<ModItem>("TrailWorkbenchItem").Item;
        int type = item.createTile;
        int style = item.placeStyle;
        int direction = 1;
        var data = TileObjectData.GetTileData(type, style);

        // This example has one design.
        if (data.RandomStyleRange > 1)
            throw new Exception("Expected one design. Check RandomStyleRange.");

        int x = Main.spawnTileX + 20, y = Main.spawnTileY - 6;
        if (!reloaded)
        {
            for (int i = x; i < x + data.Width; i++)
            {
                for (int j = y; j <= y + data.Height; j++)
                    WorldGen.KillTile(i, j, noItem: true);
                WorldGen.PlaceTile(i, y + data.Height, TileID.Dirt, mute: true, forced: true);
            }

            int px = x + data.Origin.X;
            int py = y + data.Origin.Y;

            // Preview placement.
            TileObject.CanPlace(px, py, type, style, direction, out _, onlyCheck: true);

            // Place the object with the selected variant.
            if (!TileLoader.CanPlace(px, py, type)
                || !TileObject.CanPlace(px, py, type, style, direction, out var placement)
                || !TileObject.Place(placement))
                throw new Exception("Check the placement origin, space and anchors.");

            WorldGen.SquareTileFrame(px, py);
            TileObjectData.CallPostPlacementPlayerHook(
                px, py, type, style, direction, placement.alternate, placement);
        }

        for (int i = x; i < x + data.Width; i++)
            for (int j = y; j < y + data.Height; j++)
            {
                Tile cell = Main.tile[i, j];
                if (!cell.HasTile || cell.TileType != type)
                    throw new Exception($"Missing workbench cell at {i},{j}.");

                // This workbench uses the first two cells in one row.
                int expectedX = (i - x) * 18;
                if (cell.TileFrameX != expectedX || cell.TileFrameY != 0)
                    throw new Exception($"Unexpected frame at {i},{j}: {cell.TileFrameX},{cell.TileFrameY}.");
            }

        if (!TileEntity.ByPosition.TryGetValue(new Point16(x, y), out var entity)
            || entity.type != target.Find<ModTileEntity>("BenchCounter").Type)
            throw new Exception("Missing counter at the top-left cell.");
        return new { reloaded, x, y, data.Width, data.Height, entity.ID };
    }
}
