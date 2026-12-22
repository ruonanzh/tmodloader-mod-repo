using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Text.Json;
using System.Text.Json.Serialization;
using Terraria;
using Terraria.DataStructures;
using Terraria.GameContent;
using Terraria.ID;
using Terraria.IO;
using Terraria.ModLoader;
using Terraria.ModLoader.Default;
using Terraria.ModLoader.IO;
using Terraria.ObjectData;
using Loader = Terraria.ModLoader.ModLoader;

namespace LabEdit;

public sealed class LabEdit : Mod { }

internal sealed record ValidationRequest(
    string Run, string Save, string World, string Report, string TmlVersion, string Target);

internal sealed record ValidationReport(
    string Run, int Width, int Height, string TmlVersion,
    [property: JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)] string TargetVersion);

public sealed class EditSystem : ModSystem
{
    private static readonly JsonSerializerOptions Json = new() { PropertyNamingPolicy = JsonNamingPolicy.CamelCase };
    private ValidationRequest request;
    private int loadAttempts;
    private (int X, int Y)[] savedSigns = Array.Empty<(int, int)>();

    public override void Load()
    {
        string path = Environment.GetEnvironmentVariable("TERRA_WORLD_EDIT_REQUEST");
        if (string.IsNullOrEmpty(path)) return;
        try
        {
            request = JsonSerializer.Deserialize<ValidationRequest>(File.ReadAllText(path), Json);
            Require(request != null && Guid.TryParse(request.Run, out _), "Invalid native validation request");
            Require(Main.dedServ && SamePath(Program.SavePath, request.Save) &&
                SamePath(Loader.ModPath, Path.Combine(request.Save, "Mods")), "Save isolation mismatch");
            Require(SamePath(Main.WorldPath, Path.Combine(request.Save, "Worlds")) &&
                SamePath(Main.WorldPath, Path.GetDirectoryName(request.World)) && File.Exists(request.World) &&
                SamePath(Main.worldPathName, request.World) && !Main.ActiveWorldFileData.IsCloudSave && !Main.autoGen,
                "World path isolation mismatch");
            Require(SamePath(Path.GetDirectoryName(request.Report), Path.GetDirectoryName(request.Save)) &&
                !File.Exists(request.Report), "Report path isolation mismatch");
            Require(Program.LaunchParameters.TryGetValue("-ip", out string ip) &&
                ip == "127.0.0.1" && !Netplay.UseUPNP, "Expected loopback-only server options");
            Require(BuildInfo.tMLVersion.ToString() == request.TmlVersion, "Loader version mismatch");

            On_WorldFile.LoadWorld += LoadWorld;
            On_WorldFile.LoadChests += LoadChests;
            On_WorldFile.LoadSigns += LoadSigns;
            On_WorldFile.LoadTileEntities += LoadTileEntities;
            Main.OnEnginePreload += Complete;
        }
        catch (Exception error)
        {
            Fail(error);
        }
    }

    public override void Unload()
    {
        On_WorldFile.LoadWorld -= LoadWorld;
        On_WorldFile.LoadChests -= LoadChests;
        On_WorldFile.LoadSigns -= LoadSigns;
        On_WorldFile.LoadTileEntities -= LoadTileEntities;
        Main.OnEnginePreload -= Complete;
    }

    private void LoadWorld(On_WorldFile.orig_LoadWorld original, bool fromCloud)
    {
        if (++loadAttempts != 1 || fromCloud || !SamePath(Main.worldPathName, request.World))
            Fail(new InvalidOperationException("Unexpected world load or fallback"));
        original(fromCloud);
        if (!WorldGen.loadSuccess || WorldGen.loadFailed)
            Fail(new InvalidOperationException("Native world load did not complete", WorldFile.LastThrownLoadException));
    }

    private static void LoadChests(On_WorldFile.orig_LoadChests original, BinaryReader reader)
    {
        long start = reader.BaseStream.Position;
        int count = reader.ReadInt16();
        reader.BaseStream.Position = start;
        original(reader);
        Require(Main.chest.Count(chest => chest != null) == count, "World load discarded chest records");
    }

    private void LoadSigns(On_WorldFile.orig_LoadSigns original, BinaryReader reader)
    {
        long start = reader.BaseStream.Position;
        int count = reader.ReadInt16();
        reader.BaseStream.Position = start;
        original(reader);
        // tModLoader validates signs again after restoring modded tiles from the sidecar.
        savedSigns = Main.sign.Where(sign => sign != null).Select(sign => (sign.x, sign.y)).ToArray();
        Require(savedSigns.Length == count, "World load discarded sign records");
    }

    private static void LoadTileEntities(On_WorldFile.orig_LoadTileEntities original, BinaryReader reader)
    {
        long start = reader.BaseStream.Position;
        int count = reader.ReadInt32();
        reader.BaseStream.Position = start;
        original(reader);
        Require(TileEntity.ByPosition.Count == count, "World load discarded tile entity records");
    }

    private void Complete()
    {
        try
        {
            if (loadAttempts != 1 || !WorldGen.loadSuccess || WorldGen.loadFailed || WorldFile.LastThrownLoadException != null ||
                !SamePath(Main.worldPathName, request.World) || Main.ActiveWorldFileData.IsCloudSave)
                throw new InvalidOperationException("Native world load did not complete", WorldFile.LastThrownLoadException);
            Require(!Netplay.HasClients && Main.player.All(player => player == null || !player.active),
                "Player joined validation server");
            string[] target = request.Target == null ? Array.Empty<string>() : new[] { request.Target };
            string[] expectedMods = target.Concat(new[] { "LabEdit", "ModLoader" }).OrderBy(name => name, StringComparer.Ordinal).ToArray();
            Require(Loader.Mods.Select(mod => mod.Name).OrderBy(name => name, StringComparer.Ordinal)
                .SequenceEqual(expectedMods), "Unexpected loaded mods");
            Require(Loader.Mods.Where(mod => mod.Name != "ModLoader")
                .All(mod => mod.TModLoaderVersion.ToString() == request.TmlVersion), "Mod loader version mismatch");

            string sidecar = Path.ChangeExtension(request.World, ".twld");
            Require(File.Exists(sidecar), "Native world sidecar missing");
            TagCompound data = TagIO.FromFile(sidecar);
            Require(data.ContainsKey("0header"), "Native world sidecar header missing");
            TagCompound header = data.GetCompound("0header");
            Require(header.GetList<string>("usedMods").SequenceEqual(target), "World mod list mismatch");
            Require(header.GetCompound("saveModDataErrors").Count == 0, "World contains mod save errors");
            ValidateReferences(data);
            string targetVersion = request.Target == null ? null : Loader.GetMod(request.Target).Version.ToString();
            var report = new ValidationReport(request.Run, Main.maxTilesX, Main.maxTilesY,
                BuildInfo.tMLVersion.ToString(), targetVersion);
            using (var output = new FileStream(request.Report, FileMode.CreateNew))
                JsonSerializer.Serialize(output, report, Json);
            Environment.Exit(0);
        }
        catch (Exception error)
        {
            Fail(error);
        }
    }

    private void ValidateReferences(TagCompound data)
    {
        Require(InWorld(Main.spawnTileX, Main.spawnTileY), "World spawn lies outside the map");
        foreach (Chest chest in Main.chest)
        {
            if (chest == null) continue;
            Require(InWorld(chest.x, chest.y), $"Chest outside world ({chest.x}, {chest.y})");
            Tile tile = Main.tile[chest.x, chest.y];
            Require(tile.HasTile && Main.tileContainer[tile.TileType], $"Invalid chest at ({chest.x}, {chest.y})");
            ValidateFootprint(chest.x, chest.y, tile, "chest");
        }
        var sidecarChests = new HashSet<(int, int)>();
        foreach (TagCompound chest in data.GetList<TagCompound>("chests"))
        {
            int x = chest.GetInt("x");
            int y = chest.GetInt("y");
            Require(sidecarChests.Add((x, y)), $"Duplicate modded inventory at ({x}, {y})");
            Require(Chest.FindChest(x, y) >= 0, $"Modded inventory refers to missing chest ({x}, {y})");
        }
        var signs = new HashSet<(int, int)>();
        foreach (Sign sign in Main.sign)
        {
            if (sign == null) continue;
            signs.Add((sign.x, sign.y));
            Require(InWorld(sign.x, sign.y), $"Sign outside world ({sign.x}, {sign.y})");
            Tile tile = Main.tile[sign.x, sign.y];
            Require(tile.HasTile && Main.tileSign[tile.TileType], $"Invalid sign at ({sign.x}, {sign.y})");
            ValidateFootprint(sign.x, sign.y, tile, "sign");
        }
        foreach (var (x, y) in savedSigns)
            Require(signs.Contains((x, y)), $"World load discarded sign at ({x}, {y})");

        foreach (var entry in TileEntity.ByPosition)
        {
            TileEntity entity = entry.Value;
            int x = entry.Key.X;
            int y = entry.Key.Y;
            Require(InWorld(x, y) && entity.Position == entry.Key && entity.IsTileValidForEntity(x, y),
                $"Invalid tile entity at ({x}, {y})");
        }
        var sidecarEntities = new HashSet<Point16>();
        foreach (TagCompound saved in data.GetList<TagCompound>("tileEntities"))
        {
            var position = new Point16(saved.GetShort("X"), saved.GetShort("Y"));
            Require(sidecarEntities.Add(position), $"Duplicate tile entity at ({position.X}, {position.Y})");
            Require(TileEntity.ByPosition.TryGetValue(position, out var entity),
                $"Missing tile entity at ({position.X}, {position.Y})");
            string mod = saved.GetString("mod");
            string name = saved.GetString("name");
            Require(MatchesEntity(entity, mod, name), $"Mismatched tile entity at ({position.X}, {position.Y})");
        }
        foreach (var position in PressurePlateHelper.PressurePlatesPressed.Keys)
        {
            int x = position.X;
            int y = position.Y;
            Require(InWorld(x, y), $"Pressure plate outside world ({x}, {y})");
            Tile tile = Main.tile[x, y];
            Require(tile.HasTile && TileID.Sets.PressurePlate[tile.TileType] == TileID.Sets.PressurePlate[TileID.WeightedPressurePlate],
                $"Invalid weighted pressure plate at ({x}, {y})");
        }
    }

    private static bool MatchesEntity(TileEntity entity, string mod, string name)
    {
        if (mod == "Terraria") return entity.GetType().Name == name;
        if (entity is not ModTileEntity modEntity) return false;
        if (modEntity.Mod.Name == mod && modEntity.Name == name) return true;
        return entity is UnloadedTileEntity && !ModContent.TryFind<ModTileEntity>(mod, name, out _);
    }

    private static void ValidateFootprint(int x, int y, Tile tile, string kind)
    {
        TileObjectData shape = TileObjectData.GetTileData(tile);
        if (shape == null) return;
        Require(InWorld(x + shape.Width - 1, y + shape.Height - 1) && TileObjectData.IsTopLeft(tile),
            $"Invalid {kind} origin at ({x}, {y})");
        for (int dx = 0; dx < shape.Width; dx++)
        for (int dy = 0; dy < shape.Height; dy++)
        {
            Tile part = Main.tile[x + dx, y + dy];
            Require(part.HasTile && part.TileType == tile.TileType &&
                TileObjectData.TopLeft(x + dx, y + dy) == new Point16(x, y),
                $"Invalid {kind} footprint at ({x}, {y})");
        }
    }

    private static bool InWorld(int x, int y) => WorldGen.InWorld(x, y, 0);

    private static bool SamePath(string first, string second) => !string.IsNullOrEmpty(first) &&
        !string.IsNullOrEmpty(second) && string.Equals(Path.GetFullPath(first), Path.GetFullPath(second),
            OperatingSystem.IsWindows() ? StringComparison.OrdinalIgnoreCase : StringComparison.Ordinal);

    private static void Require(bool condition, string message)
    {
        if (!condition) throw new InvalidOperationException(message);
    }

    private static void Fail(Exception error)
    {
        Console.Error.WriteLine(error);
        Console.Error.Flush();
        Environment.Exit(42);
    }
}
