using System;
using System.Collections.Generic;
using System.Linq;
using System.Reflection;
using Microsoft.Xna.Framework.Graphics;
using ReLogic.Content;
using Terraria;
using Terraria.GameContent;

namespace GameTables;

// Adapted from the Terraria GameTables exporter. The isolated server initializes Minecart.
internal static class WorldFrames
{
    static T TrackField<T>(string name) =>
        (T)typeof(Minecart).GetField(name, BindingFlags.NonPublic | BindingFlags.Static).GetValue(null);

    public static object Tracks()
    {
        int[] left = TrackField<int[]>("_leftSideConnection"), right = TrackField<int[]>("_rightSideConnection");
        var boostLeft = TrackField<bool[]>("_boostLeft");
        var heights = TrackField<int[][]>("_tileHeight");
        string[] connections = { "None", "Top", "Middle", "Bottom" };
        string[] types = { "Normal", "Pressure", "Booster" };
        string[] ends = { "", "Bumper", "Bouncy", "Ramp", "Open" };
        return TrackField<int[]>("_trackType").Select((kind, frame) => new {
            frame, type = types[kind],
            left = connections[left[frame] + 1],
            right = connections[right[frame] + 1],
            end = ends[-heights[frame].FirstOrDefault(h => h < 0)],
            boost = kind == 2 ? (boostLeft[frame] ? "Left" : "Right") : ""
        }).ToArray();
    }

    public static object Export(Dictionary<string, object> objects)
    {
        // Also include the four decorations after the route IDs.
        var tracks = Enumerable.Range(0, TrackField<Array>("_texturePosition").Length).Select(frame => {
            var rect = Minecart.GetSourceRect(frame);
            return new[] { rect.X, rect.Y, rect.Width, rect.Height };
        }).ToArray();

        // The server has no textures. Draw data reads these handles for glow overlays.
        foreach (var assets in new[] { TextureAssets.GlowMask, TextureAssets.Tile })
            for (int i = 0; i < assets.Length; i++)
                assets[i] ??= Asset<Texture2D>.Empty;
        var furniture = new Dictionary<int, object>();
        var tile = Main.tile[110, 110];
        tile.HasTile = true;
        foreach (dynamic obj in objects.Values)
        {
            if (!obj.frameImportant) continue;
            int id = obj.id;
            tile.TileType = (ushort)id;
            // One byte per cell in the order used by tile-objects.json.
            var offsets = new List<int[]>();
            var index = new List<byte>();
            foreach (dynamic style in obj.styles)
            foreach (int[][] row in style.frames)
            foreach (int[] frame in row)
            {
                short x = tile.TileFrameX = (short)frame[0], y = tile.TileFrameY = (short)frame[1];
                Main.critterCage = false;
                Main.instance.TilesRenderer.GetTileDrawData(110, 110, tile, (ushort)id, ref x, ref y,
                    out int w, out int h, out int top, out _, out int dx, out int dy, out _, out _, out _, out _);
                // Cages, bowls and jars have randomized animation rows. Keep pose zero.
                if (Main.critterCage) dy = 0;
                var rect = new[] { x + dx - frame[0], y + dy - frame[1], w, h, top };
                int slot = offsets.FindIndex(a => a.SequenceEqual(rect));
                if (slot < 0) { slot = offsets.Count; offsets.Add(rect); }
                index.Add(checked((byte)slot));
            }
            furniture[id] = new { offsets, index = index.ToArray() };
        }
        return TerrainFrames.Export(furniture, tracks);
    }
}
