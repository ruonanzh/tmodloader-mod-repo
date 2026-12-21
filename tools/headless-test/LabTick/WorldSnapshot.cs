using System.Collections.Generic;
using System.Linq;
using Terraria;
using Terraria.ID;
using Terraria.ModLoader;

namespace LabTick;

internal static class WorldSnapshot
{
    private static string TileKey(int type) =>
        TileLoader.GetTile(type)?.FullName ?? TileID.Search.GetName(type) ?? type.ToString();

    private static object ReadChest(Chest chest)
    {
        Tile tile = Main.tile[chest.x, chest.y];
        int type = tile.TileType;
        // Vanilla container styles occupy two 18-pixel columns per chest.
        int style = type == TileID.Containers || type == TileID.Containers2
            ? tile.TileFrameX / 36
            : Terraria.ObjectData.TileObjectData.GetTileStyle(tile);
        var items = chest.item.Select((item, slot) => (item, slot))
            .Where(pair => pair.item != null && !pair.item.IsAir)
            .Select(pair => new {
                pair.slot, pair.item.type, pair.item.stack, pair.item.prefix,
                key = pair.item.ModItem?.FullName ?? ItemID.Search.GetName(pair.item.type)
            }).ToArray();
        return new {
            chest.x, chest.y, chest.name, type, key = TileKey(type), style,
            frameX = tile.TileFrameX, frameY = tile.TileFrameY,
            belowSurface = chest.y > Main.worldSurface,
            capacity = chest.item.Length, free = chest.item.Length - items.Length, items
        };
    }

    public static object Capture(string run)
    {
        var counts = new int[TileLoader.TileCount];
        for (int x = 0; x < Main.maxTilesX; x++)
        for (int y = 0; y < Main.maxTilesY; y++)
        {
            Tile tile = Main.tile[x, y];
            if (tile.HasTile) counts[tile.TileType]++;
        }
        var tiles = new SortedDictionary<string, int>();
        for (int type = 0; type < counts.Length; type++)
            if (counts[type] > 0) tiles.Add(TileKey(type), counts[type]);

        return new {
            run, name = Main.worldName, seed = Main.ActiveWorldFileData.Seed,
            width = Main.maxTilesX, height = Main.maxTilesY, mode = Main.GameMode,
            spawn = new { x = Main.spawnTileX, y = Main.spawnTileY },
            layers = new { surface = Main.worldSurface, rock = Main.rockLayer, underworld = Main.UnderworldLayer },
            flags = new { Main.hardMode, WorldGen.crimson, NPC.downedSlimeKing, NPC.downedBoss1,
                NPC.downedBoss2, NPC.downedBoss3, NPC.downedQueenBee, NPC.downedMechBoss1,
                NPC.downedMechBoss2, NPC.downedMechBoss3, NPC.downedPlantBoss, NPC.downedGolemBoss,
                NPC.downedMoonlord },
            tiles,
            chests = Main.chest.Where(c => c != null).Select(ReadChest).ToArray()
        };
    }
}
