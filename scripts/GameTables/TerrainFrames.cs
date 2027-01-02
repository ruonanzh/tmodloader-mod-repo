using System;
using System.Collections.Generic;
using System.Linq;
using System.Text.Json;
using Terraria;
using Terraria.ID;

namespace GameTables;

// The same lookup layout as Terraria's GameTables. Sample the loader's own
// TileFrame and WallFrame in the isolated server, before any world is loaded.
internal static class TerrainFrames
{
    public static object Export(Dictionary<int, object> furniture, int[][] tracks)
    {
        var solids = Enumerable.Range(0, TileID.Count)
            .Where(i => Main.tileSolid[i] && !Main.tileFrameImportant[i]).ToArray();
        var soils = solids.Where(i => TileID.Sets.Grass[i] || TileID.Sets.GrassSpecial[i] ||
            TileID.Sets.NeedsGrassFraming[i] || Main.tileMoss[i] || TileID.Sets.tileMossBrick[i])
            .ToDictionary(i => i, i => Main.tileMoss[i] ? 1 : TileID.Sets.tileMossBrick[i] ? 38 :
                TileID.Sets.GrassSpecial[i] ? 59 : TileID.Sets.NeedsGrassFramingDirt[i]);
        var truncatesWalls = Enumerable.Range(0, TileID.Count).Where(i => TileID.Sets.WallsMergeWith[i]).ToArray();
        var around = new[] { (-1,-1),(0,-1),(1,-1),(-1,0),(1,0),(-1,1),(0,1),(1,1) };
        var sides = new[] { (0,-1),(-1,0),(1,0),(0,1) };
        var patterns = new List<object>();
        var signatures = new Dictionary<string, int>();

        int Sample(int id, bool wall, int soil = -1, int turf = -1)
        {
            var dirs = wall ? sides : around;
            int radix = soil < 0 ? 2 : 3;
            int masks = (int)Math.Pow(radix, dirs.Length);
            // Wall interiors repeat every three cells, in addition to large frames.
            var (width, height) = (wall, wall ? Main.wallLargeFrames[id] : Main.tileLargeFrames[id]) switch {
                (false, 0) => (1,1), (false, 1) => (3,4), (false, 2) => (2,2),
                (true, 0) => (3,3), (true, 1) => (3,12), (true, 2) => (6,6),
                _ => throw new InvalidOperationException("Unknown frame repeat")
            };
            var index = new byte[masks * width * height];
            var variants = new List<int[][]>();
            var known = new Dictionary<string, byte>();
            for (int cell = 0; cell < width * height; ++cell)
            {
                int x = 96 + cell % width, y = 96 + cell / width;
                var center = Main.tile[x, y];
                for (int mask = 0; mask < masks; ++mask)
                {
                    int code = mask;
                    foreach (var (dx, dy) in dirs)
                    {
                        int state = code % radix;
                        code /= radix;
                        var n = Main.tile[x + dx, y + dy];
                        n.ClearEverything();
                        if (state == 0) continue;
                        if (wall) n.WallType = (ushort)id;
                        else n.ResetToType((ushort)(radix == 2 ? id : state == 2 ? turf : soil));
                    }
                    var choices = new int[3][];
                    for (int v = 0; v < 3; v++)
                    {
                        center.ClearEverything();
                        if (wall)
                        {
                            center.WallType = (ushort)id;
                            center.WallFrameNumber = v;
                            Framing.WallFrame(x, y);
                            choices[v] = new[] { center.WallFrameX, center.WallFrameY };
                        }
                        else
                        {
                            center.ResetToType((ushort)id);
                            // Negative previous frames prevent recursive neighbor updates.
                            center.TileFrameX = center.TileFrameY = -1;
                            center.TileFrameNumber = v;
                            WorldGen.TileFrame(x, y, resetFrame: false, noBreak: true);
                            if (center.TileFrameX < 0 || center.TileFrameY < 0)
                                throw new InvalidOperationException($"Missing tile frame for {id} mask {mask}");
                            choices[v] = new int[] { center.TileFrameX, center.TileFrameY };
                        }
                    }
                    var key = JsonSerializer.Serialize(choices);
                    if (!known.TryGetValue(key, out byte group))
                    {
                        group = checked((byte)variants.Count);
                        known.Add(key, group);
                        variants.Add(choices);
                    }
                    index[cell * masks + mask] = group;
                }
            }
            var pattern = new { width, height, radix, index, variants };
            var signature = JsonSerializer.Serialize(pattern);
            if (!signatures.TryGetValue(signature, out int result))
            {
                result = patterns.Count;
                signatures.Add(signature, result);
                patterns.Add(pattern);
            }
            return result;
        }

        // Do not let unsupported sand create falling projectiles.
        bool previous = WorldGen.noTileActions;
        WorldGen.noTileActions = true;
        try
        {
            var tiles = new Dictionary<int, int>();
            foreach (int id in solids)
                tiles[id] = soils.TryGetValue(id, out int soil) ? Sample(id, false, soil, id) : Sample(id, false);
            foreach (var group in soils.GroupBy(pair => pair.Value))
                tiles[group.Key] = group.Select(pair => Sample(group.Key, false, group.Key, pair.Key)).Distinct().Single();
            var walls = Enumerable.Range(1, WallID.Count - 1).ToDictionary(id => id, id => Sample(id, true));
            return new { tiles, walls, patterns, soils, truncatesWalls, furniture, tracks };
        }
        finally
        {
            WorldGen.noTileActions = previous;
        }
    }
}
