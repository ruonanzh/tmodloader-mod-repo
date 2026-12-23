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
    string Run, int Width, int Height, string TmlVersion, List<string> Warnings,
    [property: JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)] string TargetVersion);

public sealed class EditSystem : ModSystem
{
    private static readonly JsonSerializerOptions Json = new() { PropertyNamingPolicy = JsonNamingPolicy.CamelCase };
    private ValidationRequest request;
    private int loadAttempts;
    private readonly List<string> warnings = new();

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

    private void Complete()
    {
        try
        {
            if (loadAttempts != 1 || !WorldGen.loadSuccess || WorldGen.loadFailed || WorldFile.LastThrownLoadException != null ||
                !SamePath(Main.worldPathName, request.World) || Main.ActiveWorldFileData.IsCloudSave)
                throw new InvalidOperationException("Native world load did not complete", WorldFile.LastThrownLoadException);
            Require(!Netplay.HasClients && Main.player.All(player => player == null || !player.active),
                "Player joined validation server");
            Require(request.Target == null || Loader.HasMod(request.Target), "Target mod did not load");

            string sidecar = Path.ChangeExtension(request.World, ".twld");
            Require(File.Exists(sidecar), "Native world sidecar missing");
            TagCompound data = TagIO.FromFile(sidecar);
            Require(data.ContainsKey("0header"), "Native world sidecar header missing");
            TagCompound header = data.GetCompound("0header");
            Check(header.GetCompound("saveModDataErrors").Count == 0, "World contains mod save errors");
            try
            {
                ValidateReferences(data);
            }
            catch (Exception error)
            {
                warnings.Add("Incomplete furniture check: " + error.Message);
            }
            string targetVersion = request.Target == null ? null : Loader.GetMod(request.Target).Version.ToString();
            var report = new ValidationReport(request.Run, Main.maxTilesX, Main.maxTilesY,
                BuildInfo.tMLVersion.ToString(), warnings, targetVersion);
            using (var output = new FileStream(request.Report, FileMode.CreateNew))
                JsonSerializer.Serialize(output, report, Json);
            Environment.Exit(0);
        }
        catch (Exception error)
        {
            Fail(error);
        }
    }

    private bool Check(bool valid, string message)
    {
        if (!valid) warnings.Add(message);
        return valid;
    }

    private void ValidateReferences(TagCompound data)
    {
        Check(InWorld(Main.spawnTileX, Main.spawnTileY), "World spawn lies outside the map");
        var containers = new HashSet<(int, int)>();
        foreach (Chest chest in Main.chest)
        {
            if (chest == null) continue;
            if (!Check(InWorld(chest.x, chest.y), $"Chest outside world ({chest.x}, {chest.y})")) continue;
            containers.Add((chest.x, chest.y));
            Tile tile = Main.tile[chest.x, chest.y];
            if (!Check(tile.HasTile && Main.tileContainer[tile.TileType], $"Invalid chest at ({chest.x}, {chest.y})")) continue;
            ValidateFootprint(chest.x, chest.y, tile, "chest");
        }
        CheckMissingRecords(containers);
        var sidecarChests = new HashSet<(int, int)>();
        foreach (TagCompound chest in data.GetList<TagCompound>("chests"))
        {
            int x = chest.GetInt("x");
            int y = chest.GetInt("y");
            Check(sidecarChests.Add((x, y)), $"Duplicate modded inventory at ({x}, {y})");
            Check(containers.Contains((x, y)), $"Modded inventory refers to missing chest ({x}, {y})");
        }
        foreach (Sign sign in Main.sign)
        {
            if (sign == null) continue;
            if (!Check(InWorld(sign.x, sign.y), $"Sign outside world ({sign.x}, {sign.y})")) continue;
            Tile tile = Main.tile[sign.x, sign.y];
            if (!Check(tile.HasTile && Main.tileSign[tile.TileType], $"Invalid sign at ({sign.x}, {sign.y})")) continue;
            ValidateFootprint(sign.x, sign.y, tile, "sign");
        }

        foreach (var entry in TileEntity.ByPosition)
        {
            TileEntity entity = entry.Value;
            int x = entry.Key.X;
            int y = entry.Key.Y;
            Check(InWorld(x, y) && entity.Position == entry.Key && entity.IsTileValidForEntity(x, y),
                $"Invalid tile entity at ({x}, {y})");
        }
        var sidecarEntities = new HashSet<Point16>();
        foreach (TagCompound saved in data.GetList<TagCompound>("tileEntities"))
        {
            var position = new Point16(saved.GetShort("X"), saved.GetShort("Y"));
            Check(sidecarEntities.Add(position), $"Duplicate tile entity at ({position.X}, {position.Y})");
            if (!Check(TileEntity.ByPosition.TryGetValue(position, out var entity),
                $"Missing tile entity at ({position.X}, {position.Y})")) continue;
            string mod = saved.GetString("mod");
            string name = saved.GetString("name");
            Check(MatchesEntity(entity, mod, name), $"Mismatched tile entity at ({position.X}, {position.Y})");
        }
        foreach (var position in PressurePlateHelper.PressurePlatesPressed.Keys)
        {
            int x = position.X;
            int y = position.Y;
            if (!Check(InWorld(x, y), $"Pressure plate outside world ({x}, {y})")) continue;
            Tile tile = Main.tile[x, y];
            Check(tile.HasTile && TileID.Sets.PressurePlate[tile.TileType] == TileID.Sets.PressurePlate[TileID.WeightedPressurePlate],
                $"Invalid weighted pressure plate at ({x}, {y})");
        }
    }

    // Only vanilla furniture with a known record requirement. Check each origin once.
    private void CheckMissingRecords(HashSet<(int, int)> containers)
    {
        for (int x = 0; x < Main.maxTilesX; x++)
        for (int y = 0; y < Main.maxTilesY; y++)
        {
            Tile tile = Main.tile[x, y];
            if (!tile.HasTile) continue;
            int type = tile.TileType;
            switch (type)
            {
                case TileID.Containers:
                case TileID.Containers2:
                case TileID.Dressers:
                    if (TileObjectData.IsTopLeft(tile) && !containers.Contains((x, y)))
                        warnings.Add($"Missing Chest for {TileID.Search.GetName(type)} at ({x}, {y})");
                    break;
                case TileID.TargetDummy:
                case TileID.ItemFrame:
                case TileID.LogicSensor:
                case TileID.DisplayDoll:
                case TileID.WeaponsRack2:
                case TileID.HatRack:
                case TileID.FoodPlatter:
                case TileID.TeleportationPylon:
                    if (TileObjectData.IsTopLeft(tile) && !TileEntity.ByPosition.ContainsKey(new Point16(x, y)))
                        warnings.Add($"Missing TileEntity for {TileID.Search.GetName(type)} at ({x}, {y})");
                    break;
            }
        }
    }

    private static bool MatchesEntity(TileEntity entity, string mod, string name)
    {
        if (mod == "Terraria") return entity.GetType().Name == name;
        if (entity is not ModTileEntity modEntity) return false;
        if (modEntity.Mod.Name == mod && modEntity.Name == name) return true;
        return entity is UnloadedTileEntity && !ModContent.TryFind<ModTileEntity>(mod, name, out _);
    }

    private void ValidateFootprint(int x, int y, Tile tile, string kind)
    {
        TileObjectData shape = TileObjectData.GetTileData(tile);
        if (shape == null) return;
        if (!Check(InWorld(x + shape.Width - 1, y + shape.Height - 1) && TileObjectData.IsTopLeft(tile),
            $"Invalid {kind} origin at ({x}, {y})")) return;
        for (int dx = 0; dx < shape.Width; dx++)
        for (int dy = 0; dy < shape.Height; dy++)
        {
            Tile part = Main.tile[x + dx, y + dy];
            if (!Check(part.HasTile && part.TileType == tile.TileType &&
                TileObjectData.TopLeft(x + dx, y + dy) == new Point16(x, y),
                $"Invalid {kind} footprint at ({x}, {y})")) return;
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
