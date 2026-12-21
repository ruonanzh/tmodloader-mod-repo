using System;
using System.Collections;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Text.Json;
using Terraria;
using Terraria.ID;

namespace LabWorld;

internal static class Survey
{
    private const int BiomeBandWidth = 24;
    private const int BiomeSampleDepth = 16;
    private const int MinLakeWidth = 8;
    private const int MinLakeDepth = 4;
    private const int MinLakeVolume = 80;
    private const int MaxWaterlineVariation = 3;
    private const int WaterColor = 0x327cca;
    private const int OpenWaterColor = 0x60d9ee;

    private record Point(int X, int Y);
    private record Center(double X, double Y);
    private record Bounds(int MinX, int MinY, int MaxX, int MaxY);
    private record BiomeBand(string Biome, int MinX, int MaxX, Dictionary<string, int> TileEvidence);
    private record WaterBody(
        string Kind, int AreaTiles, double VolumeTiles, int MaxDepthTiles, int OpenSurfaceWidthTiles,
        int SurfaceY, Center Center, Bounds Bounds, double DistanceToSpawnTiles, int HorizontalDistanceToSpawnTiles);
    private record Preview(int Width, int Height, int TilesPerPixel);
    private record SpawnPreview(int Width, int Height, int TilesPerPixel, int OriginX, int OriginY);

    public static void Capture(string dir)
    {
        int width = Main.maxTilesX;
        int height = Main.maxTilesY;
        var spawn = new Point(Main.spawnTileX, Main.spawnTileY);
        var (surface, skyWater) = ScanColumns(width, height);
        var biomes = SurveyBiomes(surface, height);
        var (water, waterLines) = SurveyWater(skyWater, height, spawn);

        int scale = (width + 1399) / 1400;
        var map = new Preview((width + scale - 1) / scale, (height + scale - 1) / scale, scale);
        int cropWidth = Math.Min(width, 960);
        int cropHeight = Math.Min(height, 224);
        var detail = new SpawnPreview(cropWidth, cropHeight, 1,
            Math.Clamp(spawn.X - cropWidth / 2, 0, width - cropWidth),
            Math.Clamp(spawn.Y - cropHeight / 3, 0, height - cropHeight));

        Directory.CreateDirectory(dir);
        File.WriteAllBytes(Path.Combine(dir, "map.rgba"),
            Draw(0, 0, map.Width, map.Height, scale, width, height, surface, waterLines, spawn));
        File.WriteAllBytes(Path.Combine(dir, "spawn.rgba"),
            Draw(detail.OriginX, detail.OriginY, detail.Width, detail.Height, 1, width, height, surface, waterLines, spawn));
        File.WriteAllText(Path.Combine(dir, "survey.json"), JsonSerializer.Serialize(new
        {
            version = 1,
            width,
            height,
            spawn,
            worldSurfaceY = Main.worldSurface,
            rockLayerY = Main.rockLayer,
            surfaceProfile = surface,
            surfaceBiomes = biomes,
            waterBodies = water,
            preview = map,
            spawnPreview = detail
        }, new JsonSerializerOptions { PropertyNamingPolicy = JsonNamingPolicy.CamelCase }));
    }

    private static (int?[] Surface, int[] SkyWater) ScanColumns(int width, int height)
    {
        const int supportOffset = 34;
        const int supportDepth = 36;
        const int minSupportTiles = 18;
        int scanDepth = Math.Min(height, (int)Main.worldSurface + 96);
        int supportLimit = Math.Min(height, scanDepth + supportOffset + supportDepth);
        int oceanLimit = Math.Min(height, (int)WorldGen.oceanLevel + 1);
        int landWaterLimit = Math.Min(height, (int)Main.worldSurface + 12);
        var surface = new int?[width];
        var skyWater = new int[width];
        var support = new int[supportLimit + 1];
        for (int x = 0; x < width; x++)
        {
            skyWater[x] = -1;
            for (int y = 0; y < supportLimit; y++)
                support[y + 1] = support[y] + (IsGround(Main.tile[x, y]) ? 1 : 0);

            for (int y = 0; y < scanDepth; y++)
            {
                if (!IsGround(Main.tile[x, y]))
                    continue;
                // A first solid tile with support well below it ignores floating islands and treetops.
                int top = Math.Min(supportLimit, y + supportOffset);
                int bottom = Math.Min(supportLimit, top + supportDepth);
                if (support[bottom] - support[top] < minSupportTiles)
                    continue;
                surface[x] = y;
                break;
            }

            int waterLimit = WorldGen.oceanDepths(x, 0) ? oceanLimit : landWaterLimit;
            for (int y = 0; y < waterLimit; y++)
            {
                Tile tile = Main.tile[x, y];
                if (WorldGen.SolidOrSlopedTile(tile))
                    break;
                if (tile.LiquidAmount == 0)
                    continue;
                // Remain above inland cave water and require a clear bank-adjacent opening.
                // A distant mainland floor also excludes floating lake basins.
                bool ocean = WorldGen.oceanDepths(x, y);
                if (tile.LiquidType == LiquidID.Water && y > 0 && Main.tile[x, y - 1].WallType == WallID.None
                    && (ocean || (surface[x] is int groundY && groundY - y <= 64)))
                    skyWater[x] = y;
                break;
            }
        }
        return (surface, skyWater);
    }

    private static bool IsGround(Tile tile) => tile.HasUnactuatedTile && Main.tileSolid[tile.TileType]
        && !Main.tileSolidTop[tile.TileType] && !TileID.Sets.Clouds[tile.TileType]
        && tile.TileType is not (TileID.LivingWood or TileID.LivingMahogany or TileID.LeafBlock
            or TileID.LivingMahoganyLeaves or TileID.Sunplate or TileID.Cactus);

    private static List<BiomeBand> SurveyBiomes(int?[] surface, int height)
    {
        var bands = new List<BiomeBand>();
        for (int x = 0; x < surface.Length; x += BiomeBandWidth)
        {
            int end = Math.Min(x + BiomeBandWidth, surface.Length);
            var evidence = new Dictionary<string, int>();
            var scores = new Dictionary<string, int>();
            for (int column = x; column < end; column++)
            {
                if (surface[column] is not int top)
                    continue;
                for (int y = top; y < Math.Min(height, top + BiomeSampleDepth); y++)
                {
                    Tile tile = Main.tile[column, y];
                    if (!tile.HasUnactuatedTile)
                        continue;
                    string biome = TileBiome(tile.TileType);
                    if (biome == "unknown")
                        continue;
                    if (biome == "desert" && tile.TileType == TileID.Sand && WorldGen.oceanDepths(column, y))
                        biome = "beach";
                    string key = TileID.Search.GetName(tile.TileType);
                    evidence[key] = evidence.GetValueOrDefault(key) + 1;
                    // Foreground evidence at the surface is stronger than deeper layers.
                    scores[biome] = scores.GetValueOrDefault(biome) + (y - top < 4 ? 3 : 1);
                }
            }
            string label = scores.OrderByDescending(pair => pair.Value)
                .ThenBy(pair => pair.Key, StringComparer.Ordinal).FirstOrDefault().Key ?? "unknown";
            if (bands.Count > 0 && bands[^1].Biome == label)
            {
                BiomeBand previous = bands[^1];
                foreach (var pair in evidence)
                    previous.TileEvidence[pair.Key] = previous.TileEvidence.GetValueOrDefault(pair.Key) + pair.Value;
                bands[^1] = previous with { MaxX = end - 1 };
            }
            else
            {
                bands.Add(new BiomeBand(label, x, end - 1, evidence));
            }
        }
        return bands;
    }

    private static string TileBiome(ushort type) => type switch
    {
        TileID.Grass or TileID.GolfGrass => "forest",
        TileID.Sand or TileID.Sandstone or TileID.HardenedSand => "desert",
        TileID.SnowBlock or TileID.IceBlock or TileID.BreakableIce => "snow",
        TileID.JungleGrass => "jungle",
        TileID.CorruptGrass or TileID.CorruptJungleGrass or TileID.Ebonstone or TileID.Ebonsand
            or TileID.CorruptIce or TileID.CorruptHardenedSand or TileID.CorruptSandstone => "corruption",
        TileID.CrimsonGrass or TileID.CrimsonJungleGrass or TileID.Crimstone or TileID.Crimsand
            or TileID.FleshIce or TileID.CrimsonHardenedSand or TileID.CrimsonSandstone => "crimson",
        TileID.HallowedGrass or TileID.GolfGrassHallowed or TileID.Pearlstone or TileID.Pearlsand
            or TileID.HallowedIce or TileID.HallowHardenedSand or TileID.HallowSandstone => "hallow",
        TileID.MushroomGrass or TileID.MushroomBlock => "mushroom",
        TileID.BlueDungeonBrick or TileID.GreenDungeonBrick or TileID.PinkDungeonBrick => "dungeon",
        TileID.Ash or TileID.AshGrass => "ash",
        _ => "unknown"
    };

    private static byte WaterAmount(int x, int y)
    {
        Tile tile = Main.tile[x, y];
        return tile.LiquidAmount != 0 && tile.LiquidType == LiquidID.Water && !WorldGen.SolidOrSlopedTile(tile)
            ? tile.LiquidAmount : (byte)0;
    }

    private static (List<WaterBody> Bodies, int[] WaterLines) SurveyWater(int[] skyWater, int height, Point spawn)
    {
        int width = skyWater.Length;
        var visited = new BitArray(width * height);
        var queue = new List<int>();
        var water = new List<WaterBody>();
        var waterLines = new int[width];
        Array.Fill(waterLines, -1);
        for (int startX = 0; startX < width; startX++)
        {
            int startY = skyWater[startX];
            if (startY < 0 || visited[startX * height + startY])
                continue;

            queue.Clear();
            Add(startX, startY);
            var exposed = new List<int>();
            long fill = 0;
            long weightedX = 0;
            long weightedY = 0;
            long minDistanceSquared = long.MaxValue;
            int minHorizontal = int.MaxValue;
            int minX = startX, maxX = startX, minY = startY, maxY = startY;
            bool reachesOceanEdge = false;
            for (int index = 0; index < queue.Count; index++)
            {
                int x = queue[index] / height;
                int y = queue[index] % height;
                int amount = WaterAmount(x, y);
                fill += amount;
                weightedX += (long)amount * x;
                weightedY += (long)amount * y;
                minX = Math.Min(minX, x);
                maxX = Math.Max(maxX, x);
                minY = Math.Min(minY, y);
                maxY = Math.Max(maxY, y);
                long dx = x - spawn.X, dy = y - spawn.Y;
                minDistanceSquared = Math.Min(minDistanceSquared, dx * dx + dy * dy);
                minHorizontal = Math.Min(minHorizontal, Math.Abs(x - spawn.X));
                if (skyWater[x] == y)
                    exposed.Add(x);
                if ((x == 0 || x == width - 1) && WorldGen.oceanDepths(x, y))
                    reachesOceanEdge = true;
                Add(x - 1, y);
                Add(x + 1, y);
                Add(x, y - 1);
                Add(x, y + 1);
            }

            if (fill < MinLakeVolume * byte.MaxValue || exposed.Count < MinLakeWidth)
                continue;
            exposed.Sort();
            var (runStart, runWidth) = FindWaterline(exposed, skyWater);
            if (runWidth < MinLakeWidth)
                continue;
            int depth = 0;
            long openFill = 0;
            for (int i = runStart; i < runStart + runWidth; i++)
            {
                int x = exposed[i];
                int y = skyWater[x];
                int bottom = y;
                while (bottom < height)
                {
                    int amount = WaterAmount(x, bottom);
                    if (amount == 0)
                        break;
                    openFill += amount;
                    bottom++;
                }
                depth = Math.Max(depth, bottom - y);
            }
            if (depth < MinLakeDepth || openFill < MinLakeVolume * byte.MaxValue)
                continue;
            for (int i = runStart; i < runStart + runWidth; i++)
                waterLines[exposed[i]] = skyWater[exposed[i]];
            int surfaceY = skyWater[exposed[runStart + runWidth / 2]];
            water.Add(new WaterBody(reachesOceanEdge ? "ocean" : "lake", queue.Count,
                Math.Round(fill / 255d, 2), depth, runWidth, surfaceY,
                new Center(Math.Round((double)weightedX / fill, 2), Math.Round((double)weightedY / fill, 2)),
                new Bounds(minX, minY, maxX, maxY), Math.Round(Math.Sqrt(minDistanceSquared), 2), minHorizontal));
        }
        return (water.OrderBy(body => body.DistanceToSpawnTiles).ThenBy(body => body.Bounds.MinX).ToList(), waterLines);

        void Add(int x, int y)
        {
            if ((uint)x >= width || (uint)y >= height)
                return;
            int key = x * height + y;
            if (visited[key] || WaterAmount(x, y) == 0)
                return;
            visited[key] = true;
            queue.Add(key);
        }
    }

    private static (int Start, int Width) FindWaterline(List<int> exposed, int[] skyWater)
    {
        int start = 0, bestStart = 0, bestWidth = 0;
        var levels = new SortedDictionary<int, int>();
        for (int end = 0; end < exposed.Count; end++)
        {
            int x = exposed[end];
            if (end > 0 && x != exposed[end - 1] + 1)
            {
                start = end;
                levels.Clear();
            }
            int level = skyWater[x];
            levels[level] = levels.GetValueOrDefault(level) + 1;
            // Reject waterfalls and large changes in elevation within the open run.
            while (levels.Last().Key - levels.First().Key > MaxWaterlineVariation)
            {
                int oldLevel = skyWater[exposed[start++]];
                if (--levels[oldLevel] == 0)
                    levels.Remove(oldLevel);
            }
            if (end - start + 1 > bestWidth)
            {
                bestStart = start;
                bestWidth = end - start + 1;
            }
        }
        return (bestStart, bestWidth);
    }

    private static byte[] Draw(
        int originX, int originY, int width, int height, int scale,
        int worldWidth, int worldHeight, int?[] surface, int[] waterLines, Point spawn)
    {
        var rgba = new byte[width * height * 4];
        for (int pixelY = 0; pixelY < height; pixelY++)
        {
            int y = originY + pixelY * scale;
            for (int pixelX = 0; pixelX < width; pixelX++)
            {
                int x = originX + pixelX * scale;
                int color = TileColor(x, y, surface[x]);
                if (scale > 1)
                {
                    // Choose from a fixed palette to keep fine terrain readable and the PNG compact.
                    int nextX = Math.Min(worldWidth - 1, x + scale / 2);
                    int nextY = Math.Min(worldHeight - 1, y + scale / 2);
                    int center = TileColor(nextX, nextY, surface[nextX]);
                    color = color == WaterColor ? color : center;
                }
                for (int column = x; column < Math.Min(x + scale, worldWidth); column++)
                {
                    if (waterLines[column] < y || waterLines[column] >= y + scale)
                        continue;
                    color = OpenWaterColor;
                    break;
                }
                SetPixel(rgba, width, pixelX, pixelY, color);
            }
        }

        int spawnX = (spawn.X - originX) / scale;
        int spawnY = (spawn.Y - originY) / scale;
        for (int dy = -8; dy <= 8; dy++)
        {
            for (int dx = -8; dx <= 8; dx++)
            {
                int x = spawnX + dx, y = spawnY + dy;
                int edge = Math.Abs(dx) + Math.Abs(dy);
                if ((uint)x >= width || (uint)y >= height || edge > 8)
                    continue;
                if (edge >= 6)
                    SetPixel(rgba, width, x, y, edge >= 7 ? 0x221b2a : 0xffd85a);
                else if ((dx == 0 && Math.Abs(dy) <= 3) || (dy == 0 && Math.Abs(dx) <= 3))
                    SetPixel(rgba, width, x, y, 0xfff6ce);
            }
        }
        return rgba;
    }

    private static void SetPixel(byte[] rgba, int width, int x, int y, int color)
    {
        int offset = (y * width + x) * 4;
        rgba[offset] = (byte)(color >> 16);
        rgba[offset + 1] = (byte)(color >> 8);
        rgba[offset + 2] = (byte)color;
        rgba[offset + 3] = byte.MaxValue;
    }

    private static int TileColor(int x, int y, int? groundY)
    {
        Tile tile = Main.tile[x, y];
        if (tile.LiquidAmount >= 32 && !WorldGen.SolidOrSlopedTile(tile))
            return tile.LiquidType switch
            {
                LiquidID.Water => WaterColor,
                LiquidID.Lava => 0xf27337,
                LiquidID.Honey => 0xdba038,
                LiquidID.Shimmer => 0xc69ee5,
                _ => 0xc0b8aa
            };
        if (tile.HasUnactuatedTile)
            return tile.TileType switch
            {
                TileID.Grass or TileID.GolfGrass => 0x6bb746,
                TileID.JungleGrass or TileID.JunglePlants or TileID.JunglePlants2 or TileID.JungleVines => 0x3bac68,
                TileID.Plants or TileID.Plants2 or TileID.Vines or TileID.LeafBlock => 0x74a751,
                TileID.Trees or TileID.PalmTree or TileID.LivingWood or TileID.LivingMahogany => 0x735a3d,
                TileID.Mud => 0x51463d,
                TileID.Dirt => 0x796049,
                TileID.ClayBlock => 0xa26956,
                TileID.Stone or TileID.Silt => 0x686775,
                TileID.SnowBlock => 0xcde4ec,
                TileID.IceBlock or TileID.BreakableIce or TileID.Slush => 0x78adcf,
                TileID.Sand or TileID.Cactus => 0xe3c087,
                TileID.HardenedSand or TileID.Sandstone => 0xbd996c,
                TileID.Cloud or TileID.RainCloud or TileID.SnowCloud => 0xdadbdc,
                TileID.CorruptGrass or TileID.CorruptJungleGrass or TileID.Ebonstone or TileID.Ebonsand
                    or TileID.CorruptIce or TileID.CorruptHardenedSand or TileID.CorruptSandstone => 0x8371aa,
                TileID.CrimsonGrass or TileID.CrimsonJungleGrass or TileID.Crimstone or TileID.Crimsand
                    or TileID.FleshIce or TileID.CrimsonHardenedSand or TileID.CrimsonSandstone => 0xa84d5f,
                TileID.HallowedGrass or TileID.GolfGrassHallowed or TileID.Pearlstone or TileID.Pearlsand
                    or TileID.HallowedIce or TileID.HallowHardenedSand or TileID.HallowSandstone => 0xa3cf9b,
                TileID.MushroomGrass or TileID.MushroomBlock or TileID.MushroomTrees => 0x577dc3,
                TileID.BlueDungeonBrick => 0x556a9e,
                TileID.GreenDungeonBrick => 0x61846e,
                TileID.PinkDungeonBrick => 0x9b6e87,
                TileID.Ash or TileID.AshGrass => 0x57505a,
                TileID.Granite or TileID.GraniteBlock => 0x454969,
                TileID.Marble or TileID.MarbleBlock => 0xc0bcb6,
                TileID.Hellstone or TileID.HellstoneBrick => 0x91453e,
                _ => 0x8b7b71
            };
        if (tile.WallType != WallID.None)
            return y < Main.rockLayer ? 0x413933 : 0x3b3641;
        if (y >= Main.UnderworldLayer)
            return 0x372124;
        if (y >= (groundY ?? Main.worldSurface))
            return 0x292532;
        return y < Main.worldSurface * 0.45 ? 0x293750 : 0x416c89;
    }
}
