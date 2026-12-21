using System;
using System.Collections.Generic;
using System.Linq;
using System.Text.Json.Serialization;
using Terraria;
using Terraria.DataStructures;
using Terraria.ID;
using Terraria.ObjectData;

namespace LabEdit;

internal sealed record Operation(
    [property: JsonRequired] string Layer,
    [property: JsonRequired] int? Id,
    [property: JsonRequired] int X,
    [property: JsonRequired] int Y,
    [property: JsonRequired] int Width,
    [property: JsonRequired] int Height,
    int? Amount);

internal readonly record struct Layers(int? Tile, ushort Wall, byte LiquidAmount, int LiquidType)
{
    public static Layers Read(Tile tile) => new(
        tile.HasTile ? tile.TileType : null, tile.WallType,
        tile.LiquidAmount, tile.LiquidAmount == 0 ? LiquidID.Water : tile.LiquidType);

    public Layers With(Operation operation) => operation.Layer switch
    {
        "tile" => this with { Tile = operation.Id },
        "wall" => this with { Wall = (ushort)(operation.Id ?? WallID.None) },
        "liquid" => this with
        {
            LiquidAmount = operation.Id == null ? (byte)0 : (byte)(operation.Amount ?? byte.MaxValue),
            LiquidType = operation.Id == null ? LiquidID.Water : operation.Id.Value - 1,
        },
        _ => throw new InvalidOperationException("Invalid edit layer"),
    };
}

internal static class RectangleEdits
{
    public static (int Tiles, int Walls, int Liquids) Apply(Operation[] operations)
    {
        Require(operations is { Length: > 0 and <= 256 }, "Expected 1 to 256 edit rectangles");
        var protectedPositions = TileEntity.ByPosition.Keys.ToHashSet();
        foreach (Chest chest in Main.chest)
        {
            if (chest == null) continue;
            Tile tile = Main.tile[chest.x, chest.y];
            ProtectFootprint(chest.x, chest.y, TileID.Sets.BasicDresser[tile.TileType] ? 3 : 2, 2);
        }
        foreach (Sign sign in Main.sign)
        {
            if (sign != null) ProtectFootprint(sign.x, sign.y, 2, 2);
        }

        var plan = new Dictionary<(int X, int Y), Layers>();
        long totalArea = 0;
        foreach (Operation operation in operations)
        {
            Require(operation != null, "Invalid edit rectangle");
            CheckOperation(operation);
            int endX = operation.X + operation.Width;
            int endY = operation.Y + operation.Height;
            totalArea += (long)operation.Width * operation.Height;
            Require(totalArea <= 1_000_000, "Edit area exceeds 1000000 cells");

            for (int x = operation.X; x < endX; x++)
            for (int y = operation.Y; y < endY; y++)
            {
                Tile tile = Main.tile[x, y];
                Require(!protectedPositions.Contains(new Point16(x, y)) && !IsComplex(tile) &&
                    tile.WallType < WallID.Count, $"Protected world cell ({x}, {y})");
                var point = (x, y);
                if (!plan.TryGetValue(point, out Layers state)) state = Layers.Read(tile);
                if (operation.Layer == "tile" && state.Tile != operation.Id)
                {
                    Require(!tile.HasActuator && !tile.IsActuated && !SupportsObject(x, y),
                        $"Protected foreground at ({x}, {y})");
                }
                plan[point] = state.With(operation);
            }
        }

        foreach (var (point, state) in plan)
        {
            Layers before = Layers.Read(Main.tile[point.X, point.Y]);
            bool newLiquid = before.LiquidAmount != state.LiquidAmount || before.LiquidType != state.LiquidType;
            bool newSolid = before.Tile == null && state.Tile != null;
            Require(state.Tile == null || state.LiquidAmount == 0 || !(newLiquid || newSolid),
                $"Liquid requires an open cell ({point.X}, {point.Y})");
        }

        int tiles = 0, walls = 0, liquids = 0;
        foreach (var (point, state) in plan)
        {
            Tile tile = Main.tile[point.X, point.Y];
            Layers before = Layers.Read(tile);
            if (before.Tile != state.Tile)
            {
                if (state.Tile is int id)
                {
                    tile.HasTile = true;
                    tile.TileType = (ushort)id;
                    tile.TileFrameX = 0;
                    tile.TileFrameY = 0;
                }
                else
                {
                    tile.Clear(TileDataType.Tile | TileDataType.TilePaint | TileDataType.Slope);
                }
                tiles++;
            }
            if (before.Wall != state.Wall)
            {
                tile.WallType = state.Wall;
                tile.WallFrameX = 0;
                tile.WallFrameY = 0;
                if (state.Wall == WallID.None) tile.ClearWallPaintAndCoating();
                walls++;
            }
            if (before.LiquidAmount != state.LiquidAmount || before.LiquidType != state.LiquidType)
            {
                tile.Clear(TileDataType.Liquid);
                tile.LiquidAmount = state.LiquidAmount;
                tile.LiquidType = state.LiquidType;
                liquids++;
            }
        }
        return (tiles, walls, liquids);

        void ProtectFootprint(int x, int y, int width, int height)
        {
            for (int dx = 0; dx < width; dx++)
            for (int dy = 0; dy < height; dy++)
                protectedPositions.Add(new Point16(x + dx, y + dy));
        }
    }

    private static void CheckOperation(Operation operation)
    {
        Require(operation.X > 0 && operation.Y > 0 && operation.Width > 0 && operation.Height > 0 &&
            (long)operation.X + operation.Width < Main.maxTilesX &&
            (long)operation.Y + operation.Height < Main.maxTilesY, "Edit rectangle outside editable world bounds");
        bool validId = operation.Id == null || operation.Layer switch
        {
            "tile" => operation.Id is int tile && IsOrdinaryTile(tile) && !TileID.Sets.Falling[tile],
            "wall" => operation.Id > WallID.None && operation.Id < WallID.Count,
            "liquid" => operation.Id is >= 1 and <= 4,
            _ => false,
        };
        Require(operation.Layer is "tile" or "wall" or "liquid" && validId, "Invalid edit layer or material ID");
        Require(operation.Amount == null ||
            (operation.Layer == "liquid" && operation.Id != null && operation.Amount is > 0 and <= byte.MaxValue),
            "Invalid liquid amount");
    }

    private static bool IsOrdinaryTile(int id) => id >= 0 && id < TileID.Count &&
        Main.tileSolid[id] && !Main.tileSolidTop[id] && !Main.tileFrameImportant[id] &&
        !TileID.Sets.NotReallySolid[id] && !TileID.Sets.ClearedOnWorldLoad[id];

    private static bool IsComplex(Tile tile) => tile.HasTile && !IsOrdinaryTile(tile.TileType);

    private static bool SupportsObject(int x, int y)
    {
        Tile above = Main.tile[x, y - 1];
        Tile below = Main.tile[x, y + 1];
        Tile left = Main.tile[x - 1, y];
        Tile right = Main.tile[x + 1, y];
        // Trees and some vanilla objects have special bottom anchors outside TileObjectData.
        return IsComplex(above) || (above.HasTile && TileID.Sets.Falling[above.TileType]) ||
            (IsComplex(below) && TileObjectData.GetTileData(below)?.AnchorTop.tileCount > 0) ||
            (IsComplex(left) && TileObjectData.GetTileData(left)?.AnchorRight.tileCount > 0) ||
            (IsComplex(right) && TileObjectData.GetTileData(right)?.AnchorLeft.tileCount > 0);
    }

    internal static void Require(bool condition, string message)
    {
        if (!condition) throw new InvalidOperationException(message);
    }
}
