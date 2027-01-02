using System;
using System.Collections.Generic;
using System.Linq;
using Terraria;
using Terraria.DataStructures;
using Terraria.ID;
using Terraria.ModLoader;
using Terraria.ObjectData;

namespace GameTables;

internal static class TileObjects
{
    public static Dictionary<string, object> Export(IEnumerable<(int tile, int style)> placements)
    {
        var styles = placements.Where(p => p.tile >= 0 && p.style >= 0).ToLookup(p => p.tile, p => p.style);
        var result = new Dictionary<string, object>();
        for (int id = 0; id < TileID.Count; id++)
        {
            if (TileObjectData.GetTileData(id, 0) == null) continue;
            // Door items place the closed tile. Opening it preserves the material.
            var source = id == TileID.OpenDoor ? TileID.ClosedDoor : id;
            var record = FurnitureRecord.ForTile(id);
            var variants = Variants(id, styles[source]);
            bool frameImportant = Main.tileFrameImportant[id];
            result.Add("Terraria/" + TileID.Search.GetName(id), record == null
                ? new { id, frameImportant, styles = variants }
                : new { id, frameImportant, record, styles = variants });
        }
        return result;
    }

    public static Dictionary<string, object> Export(Mod mod)
    {
        var items = mod.GetContent<ModItem>().ToLookup(i => i.Item.createTile);
        var result = new Dictionary<string, object>();
        foreach (var tile in mod.GetContent<ModTile>())
        {
            int id = tile.Type;
            var placements = items[id].Select(i => new { name = i.FullName, style = i.Item.placeStyle }).ToArray();
            result.Add(tile.FullName, new {
                id, frameImportant = Main.tileFrameImportant[id], items = placements,
                styles = Variants(id, placements.Select(i => i.style))
            });
        }
        return result;
    }

    private static List<object> Variants(int id, IEnumerable<int> styles)
    {
        var variants = new List<object>();
        foreach (int style in styles.Where(s => s >= 0).Append(0).Distinct().OrderBy(s => s))
        {
            var primary = TileObjectData.GetTileData(id, style);
            if (primary == null) continue;
            for (int alternate = 0; ; alternate++)
            {
                var data = TileObjectData.GetTileData(id, style, alternate);
                // GetTileData falls back to the primary object after the last alternate.
                if (alternate > 0 && data == primary) break;
                var offsets = data.SpecificRandomStyles?.Select(s => s - style)
                    ?? Enumerable.Range(0, Math.Max(1, data.RandomStyleRange));
                foreach (int random in offsets)
                    variants.Add(Describe(id, data, style, alternate, random));
            }
        }
        return variants;
    }

    private static object Anchor(AnchorData a) => a.tileCount == 0 ? null :
        new { type = a.type.ToString(), start = a.checkStart, width = a.tileCount };

    private static object Describe(int id, TileObjectData data, int style, int alternate, int random)
    {
        // TileObject.Place uses the placement wrap, not the preview's visual overrides.
        int slot = data.CalculatePlacementStyle(style, alternate, random);
        int line = 0;
        if (data.StyleWrapLimit > 0)
        {
            line = slot / data.StyleWrapLimit * data.StyleLineSkip;
            slot %= data.StyleWrapLimit;
        }
        int x = data.CoordinateFullWidth * (data.StyleHorizontal ? slot : line);
        int y = data.CoordinateFullHeight * (data.StyleHorizontal ? line : slot);
        // WorldGen.OpenDoor stores the hinge on the X axis, unlike TileObject.Place.
        if (id == TileID.OpenDoor)
        {
            x = style / 36 * 72 + (data.Direction == Terraria.Enums.TileObjectDirection.PlaceLeft ? 36 : 0);
            y = style % 36 * 54;
        }
        var frames = new int[data.Height][][];
        for (int row = 0; row < data.Height; row++)
        {
            frames[row] = new int[data.Width][];
            for (int col = 0; col < data.Width; col++)
                frames[row][col] = new[] { x + col * (data.CoordinateWidth + data.CoordinatePadding), y };
            y += data.CoordinateHeights[row] + data.CoordinatePadding;
        }
        return new {
            style, alternate, random, width = data.Width, height = data.Height,
            coordinateWidth = data.CoordinateWidth,
            coordinateHeights = data.CoordinateHeights,
            coordinatePadding = data.CoordinatePadding,
            origin = new[] { data.Origin.X, data.Origin.Y }, direction = data.Direction.ToString(), frames,
            anchorTop = Anchor(data.AnchorTop), anchorBottom = Anchor(data.AnchorBottom),
            anchorLeft = Anchor(data.AnchorLeft), anchorRight = Anchor(data.AnchorRight),
            anchorWall = data.AnchorWall, waterPlacement = data.WaterPlacement.ToString(),
            lavaPlacement = data.LavaPlacement.ToString()
        };
    }
}
