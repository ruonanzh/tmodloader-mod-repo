using System;
using System.IO;
using Terraria;
using Terraria.ID;
using static LabEdit.RectangleEdits;

namespace LabEdit;

internal static class BinaryEdits
{
    private const byte Foreground = 1;
    private const byte Wall = 2;
    private const byte Liquid = 4;
    private const byte AllLayers = Foreground | Wall | Liquid;

    internal static (int Tiles, int Walls, int Liquids) Apply(string path)
    {
        using var stream = new FileStream(path, FileMode.Open, FileAccess.Read, FileShare.Read, 64 * 1024);
        using var input = new BinaryReader(stream);
        Require(input.ReadUInt32() == 0x31505754, "Invalid TWP1 patch signature");
        uint count = input.ReadUInt32();
        Require(count <= (long)(Main.maxTilesX - 2) * (Main.maxTilesY - 2), "Too many binary patch cells");
        long start = stream.Position;
        var protectedPositions = ProtectedPositions();
        int tiles = 0, walls = 0, liquids = 0;

        // Validate against the original world before any edits can affect neighbor checks.
        ReadCells(apply: false);
        stream.Position = start;
        ReadCells(apply: true);
        return (tiles, walls, liquids);

        void ReadCells(bool apply)
        {
            int previousX = 0, previousY = 0;
            for (uint index = 0; index < count; index++)
            {
                int x = input.ReadInt32();
                int y = input.ReadInt32();
                byte mask = input.ReadByte();
                Require(x > 0 && y > 0 && x < Main.maxTilesX - 1 && y < Main.maxTilesY - 1,
                    "Binary patch cell outside editable world bounds");
                Require(x > previousX || (x == previousX && y > previousY),
                    "Binary patch cells must be strictly increasing in x, then y");
                Require(mask != 0 && (mask & ~AllLayers) == 0, "Invalid binary patch layer mask");
                previousX = x;
                previousY = y;

                Tile tile = Main.tile[x, y];
                Layers before = Layers.Read(tile);
                Layers state = before;
                if ((mask & Foreground) != 0)
                {
                    ushort id = input.ReadUInt16();
                    state = state with { Tile = id == ushort.MaxValue ? null : id };
                    Require(id == ushort.MaxValue || id == before.Tile || CanPlaceTile(id),
                        "Invalid binary patch tile ID");
                }
                if ((mask & Wall) != 0)
                {
                    ushort id = input.ReadUInt16();
                    Require(id < WallID.Count, "Invalid binary patch wall ID");
                    state = state with { Wall = id };
                }
                if ((mask & Liquid) != 0)
                {
                    byte amount = input.ReadByte();
                    byte type = input.ReadByte();
                    Require(type <= LiquidID.Shimmer && (amount != 0 || type == LiquidID.Water),
                        "Invalid binary patch liquid type");
                    state = state with { LiquidAmount = amount, LiquidType = type };
                }
                if (apply)
                {
                    ApplyCell(tile, before, state, ref tiles, ref walls, ref liquids);
                }
                else
                {
                    if (IsProtected(tile, protectedPositions, x, y))
                        throw new InvalidOperationException($"Protected world cell ({x}, {y})");
                    if (before.Tile != state.Tile && IsForegroundProtected(tile, x, y))
                        throw new InvalidOperationException($"Protected foreground at ({x}, {y})");
                    CheckLiquid(before, state, x, y);
                }
            }
            Require(stream.Position == stream.Length, "Trailing bytes in binary patch");
        }
    }

    internal static void ExportProtection(string path)
    {
        using var stream = new FileStream(path, FileMode.CreateNew);
        using var output = new BinaryWriter(stream);
        output.Write(0x31495754u);
        output.Write(Main.maxTilesX);
        output.Write(Main.maxTilesY);
        var protectedPositions = ProtectedPositions();
        var column = new byte[Main.maxTilesY];
        for (int x = 0; x < Main.maxTilesX; x++)
        {
            for (int y = 0; y < Main.maxTilesY; y++)
            {
                Tile tile = Main.tile[x, y];
                column[y] = x == 0 || y == 0 || x >= Main.maxTilesX - 1 || y >= Main.maxTilesY - 1
                    || IsProtected(tile, protectedPositions, x, y)
                    ? AllLayers
                    : IsForegroundProtected(tile, x, y) ? Foreground : (byte)0;
            }
            output.Write(column);
        }
    }
}
