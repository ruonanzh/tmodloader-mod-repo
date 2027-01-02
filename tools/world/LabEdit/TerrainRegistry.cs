using System.Text.Json;
using System.Text.Json.Nodes;
using Terraria;
using Terraria.ID;
using Terraria.ModLoader;
using Terraria.ModLoader.Core;
using Terraria.ObjectData;

// Shared by LabWorld and LabEdit. Read registered defaults while the target
// is loaded. Never invoke a mod's framing or drawing code for the preview.
internal static class TerrainRegistry
{
    public static JsonObject Capture(Mod mod)
    {
        try
        {
            var tiles = new JsonObject();
            var walls = new JsonObject();
            foreach (var tile in mod.GetContent<ModTile>())
            {
                int id = tile.Type;
                if (Main.tileFrameImportant[id])
                {
                    // TileLoader.SetDrawPositions uses style 0 even for other saved styles.
                    if (TileObjectData.GetTileData(id, 0) is { } data)
                        tiles[tile.FullName] = JsonSerializer.SerializeToNode(new {
                            coordinateWidth = data.CoordinateWidth,
                            coordinateHeights = data.CoordinateHeights[..data.Height],
                            coordinatePadding = data.CoordinatePadding,
                            coordinateFullHeight = data.CoordinateFullHeight,
                            drawYOffset = data.DrawYOffset
                        });
                    continue;
                }
                var entry = new JsonObject();
                if (Main.tileSolid[id]) entry["solid"] = true;
                if (Main.tileLargeFrames[id] is 1 or 2) entry["largeFrames"] = Main.tileLargeFrames[id];
                if (TileID.Sets.GemsparkFramingTypes[id] != 0 && LoaderUtils.HasOverride(tile, t => t.TileFrame))
                    entry["eightWay"] = true;
                if (Main.tileMoss[id])
                {
                    entry["soil"] = TileID.Stone;
                    entry["moss"] = true;
                }
                else if (TileID.Sets.tileMossBrick[id]) entry["soil"] = TileID.GrayBrick;
                else if (TileID.Sets.GrassSpecial[id]) entry["soil"] = TileID.Mud;
                else if (TileID.Sets.Grass[id] || TileID.Sets.NeedsGrassFraming[id])
                    entry["soil"] = TileID.Sets.NeedsGrassFramingDirt[id];
                if (LoaderUtils.HasOverride(tile, t => t.AnimateIndividualTile)) entry["paged"] = true;
                if (entry.Count != 0) tiles[tile.FullName] = entry;
            }
            foreach (var wall in mod.GetContent<ModWall>())
            {
                var entry = new JsonObject();
                if (Main.wallLargeFrames[wall.Type] is 1 or 2) entry["largeFrames"] = Main.wallLargeFrames[wall.Type];
                walls[wall.FullName] = entry;
            }
            return tiles.Count + walls.Count == 0 ? null : new JsonObject { ["tiles"] = tiles, ["walls"] = walls };
        }
        catch
        {
            // Optional preview metadata must not prevent saving a playable world.
            return null;
        }
    }
}
