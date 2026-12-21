using System;
using System.Buffers.Binary;
using System.Collections;
using System.IO;
using System.Linq;
using System.Security.Cryptography;
using System.Text.Json;
using Terraria;
using Terraria.ID;
using Terraria.IO;
using Terraria.ModLoader;
using Terraria.ModLoader.IO;
using Loader = Terraria.ModLoader.ModLoader;
using static LabEdit.RectangleEdits;

namespace LabEdit;

public sealed class LabEdit : Mod { }

internal sealed record EditRequest(
    string Run, string Mode, string Save, string World, string Report, string TmlVersion,
    string Target, string TargetVersion, Operation[] Operations, string ExpectedReport,
    string PatchPath, string ProtectedIndexPath);

internal sealed record EditReport(
    string Run, string Mode, int Width, int Height, int TilesChanged, int WallsChanged,
    int LiquidsChanged, string Digest);

public sealed class EditSystem : ModSystem
{
    private static readonly JsonSerializerOptions Json = new() { PropertyNamingPolicy = JsonNamingPolicy.CamelCase };
    private EditRequest request;
    private bool reachedWorld;

    public override void Load()
    {
        string path = Environment.GetEnvironmentVariable("TERRA_WORLD_EDIT_REQUEST");
        if (string.IsNullOrEmpty(path)) return;
        try
        {
            request = JsonSerializer.Deserialize<EditRequest>(File.ReadAllText(path), Json);
            Require(request != null && Guid.TryParse(request.Run, out _) && request.Mode is "edit" or "verify" or "protection",
                "Invalid native edit request");
            Require(Main.dedServ && SamePath(Program.SavePath, request.Save) &&
                SamePath(Loader.ModPath, Path.Combine(request.Save, "Mods")), "Save isolation mismatch");
            Require(SamePath(Main.WorldPath, Path.Combine(request.Save, "Worlds")) &&
                SamePath(Main.WorldPath, Path.GetDirectoryName(request.World)) && File.Exists(request.World) &&
                SamePath(Main.worldPathName, request.World) && !Main.ActiveWorldFileData.IsCloudSave && !Main.autoGen,
                "World path isolation mismatch");
            Require(WithinRun(request.Report) && !File.Exists(request.Report), "Report path isolation mismatch");
            Require(request.Mode == "verify" ? !string.IsNullOrEmpty(request.ExpectedReport) :
                string.IsNullOrEmpty(request.ExpectedReport), "Expected edit report mismatch");
            Require(request.PatchPath == null ||
                (request.Mode == "edit" && request.Operations == null && WithinRun(request.PatchPath) &&
                    File.Exists(request.PatchPath) && !SamePath(request.Report, request.PatchPath)), "Patch path isolation mismatch");
            Require(request.Mode == "protection"
                ? WithinRun(request.ProtectedIndexPath) && !File.Exists(request.ProtectedIndexPath) &&
                    !SamePath(request.Report, request.ProtectedIndexPath)
                : request.ProtectedIndexPath == null, "Protection index path isolation mismatch");
            Require(Program.LaunchParameters.TryGetValue("-ip", out string ip) &&
                ip == "127.0.0.1" && !Netplay.UseUPNP, "Expected loopback-only server options");
            Require(BuildInfo.tMLVersion.ToString() == request.TmlVersion, "Loader version mismatch");
            On_Liquid.QuickWater += BeforeLiquidSettle;
            Main.OnEnginePreload += UnexpectedPreload;
        }
        catch (Exception error)
        {
            Fail(error);
        }
    }

    public override void Unload()
    {
        if (request == null) return;
        On_Liquid.QuickWater -= BeforeLiquidSettle;
        Main.OnEnginePreload -= UnexpectedPreload;
    }

    public override void PostWorldLoad() => reachedWorld = request != null;

    private void BeforeLiquidSettle(On_Liquid.orig_QuickWater original, int verbose, int minY, int maxY)
    {
        if (!reachedWorld || !WorldGen.gen || verbose != 2 || minY != -1 || maxY != -1)
        {
            original(verbose, minY, maxY);
            return;
        }
        // The pair and all PostWorldLoad callbacks are complete. Startup liquid simulation has not run.
        try
        {
            Require(WorldGen.loadSuccess && !WorldGen.loadFailed && SamePath(Main.worldPathName, request.World) &&
                !Main.ActiveWorldFileData.IsCloudSave, "Native world load failed");
            Require(!Netplay.HasClients && Main.player.All(player => player == null || !player.active),
                "Player joined edit server");
            string[] target = request.Target == null ? Array.Empty<string>() : new[] { request.Target };
            string[] expectedMods = target.Concat(new[] { "LabEdit", "ModLoader" }).OrderBy(name => name, StringComparer.Ordinal).ToArray();
            Require(Loader.Mods.Select(mod => mod.Name).OrderBy(name => name, StringComparer.Ordinal)
                .SequenceEqual(expectedMods), "Unexpected loaded mods");
            Require(Loader.Mods.Where(mod => mod.Name != "ModLoader")
                .All(mod => mod.TModLoaderVersion.ToString() == request.TmlVersion), "Mod loader version mismatch");
            if (request.TargetVersion != null)
                Require(request.Target != null && Loader.GetMod(request.Target).Version.ToString() == request.TargetVersion,
                    "Target mod version mismatch");

            string sidecar = Path.ChangeExtension(request.World, ".twld");
            Require(File.Exists(sidecar), "Native world sidecar missing");
            TagCompound before = TagIO.FromFile(sidecar);
            TagCompound header = before.GetCompound("0header");
            Require(header.GetList<string>("usedMods").SequenceEqual(target), "World mod list mismatch");
            Require(header.GetCompound("saveModDataErrors").Count == 0, "Source world contains mod save errors");

            EditReport report = request.Mode switch
            {
                "edit" => Edit(sidecar, before),
                "verify" => Verify(),
                "protection" => ExportProtection(),
                _ => throw new InvalidOperationException("Invalid native edit mode"),
            };
            using (var output = new FileStream(request.Report, FileMode.CreateNew))
                JsonSerializer.Serialize(output, report, Json);
            Environment.Exit(0);
        }
        catch (Exception error)
        {
            Fail(error);
        }
    }

    private EditReport Edit(string sidecar, TagCompound before)
    {
        var (tiles, walls, liquids) = request.PatchPath == null
            ? Apply(request.Operations)
            : BinaryEdits.Apply(request.PatchPath);
        string digest = CaptureDigest();
        WorldFile.SaveWorld(useCloudSaving: false);
        Require(File.Exists(request.World + ".bak") && File.Exists(sidecar + ".bak"), "Native pair save did not complete");
        TagCompound after = TagIO.FromFile(sidecar);
        TagCompound header = after.GetCompound("0header");
        Require(header.GetCompound("saveModDataErrors").Count == 0, "A mod failed to save world data");
        var used = header.GetList<string>("usedMods");
        Require(used.Count(name => name == "LabEdit") == 1, "Saved editor metadata missing");
        header["usedMods"] = used.Where(name => name != "LabEdit").ToList();
        TagCompound oldHeader = before.GetCompound("0header");
        if (oldHeader.ContainsKey("usedModPack"))
            header["usedModPack"] = oldHeader.GetString("usedModPack");
        else
            header.Remove("usedModPack");
        Require(after.Count == before.Count, "World sidecar sections changed");
        foreach (var entry in before)
            Require(after.ContainsKey(entry.Key) && TagsEqual(entry.Value, after[entry.Key]),
                $"World sidecar data changed in {entry.Key}");
        string temporary = sidecar + ".tmp";
        Require(!File.Exists(temporary), "Sidecar temporary file already exists");
        TagIO.ToFile(after, temporary);
        File.Move(temporary, sidecar, overwrite: true);
        return new EditReport(request.Run, request.Mode, Main.maxTilesX, Main.maxTilesY, tiles, walls, liquids, digest);
    }

    private EditReport ExportProtection()
    {
        BinaryEdits.ExportProtection(request.ProtectedIndexPath);
        return new EditReport(request.Run, request.Mode, Main.maxTilesX, Main.maxTilesY, 0, 0, 0, CaptureDigest());
    }

    private EditReport Verify()
    {
        var expected = JsonSerializer.Deserialize<EditReport>(File.ReadAllText(request.ExpectedReport), Json);
        Require(expected != null && expected.Run == request.Run && expected.Mode == "edit",
            "Expected report belongs to another native run");
        Require(expected.Width == Main.maxTilesX && expected.Height == Main.maxTilesY,
            "Fresh native world dimensions mismatch");
        Require(expected.Digest == CaptureDigest(), "Fresh native world readback mismatch");
        return expected with { Mode = request.Mode };
    }

    private static bool TagsEqual(object first, object second)
    {
        if (first.GetType() != second.GetType()) return false;
        if (first is TagCompound compound)
        {
            var other = (TagCompound)second;
            return compound.Count == other.Count &&
                compound.All(entry => other.ContainsKey(entry.Key) && TagsEqual(entry.Value, other[entry.Key]));
        }
        if (first is byte[] bytes) return bytes.AsSpan().SequenceEqual((byte[])second);
        if (first is int[] integers) return integers.AsSpan().SequenceEqual((int[])second);
        if (first is IList list)
        {
            var other = (IList)second;
            if (list.Count != other.Count) return false;
            for (int index = 0; index < list.Count; index++)
            {
                if (!TagsEqual(list[index], other[index])) return false;
            }
            return true;
        }
        return first.Equals(second);
    }

    private static string CaptureDigest()
    {
        using var hash = IncrementalHash.CreateHash(HashAlgorithmName.SHA256);
        using var identity = new MemoryStream();
        using var writer = new BinaryWriter(identity);
        writer.Write(Main.ActiveWorldFileData.UniqueId.ToByteArray());
        writer.Write(Main.worldName);
        writer.Write(Main.worldID);
        writer.Write(Main.GameMode);
        writer.Write(Main.spawnTileX);
        writer.Write(Main.spawnTileY);
        writer.Write(Main.ActiveWorldFileData.SeedText);
        writer.Write(WorldGen.crimson);
        foreach (Chest chest in Main.chest.Where(chest => chest != null).OrderBy(chest => (chest.x, chest.y)))
        {
            writer.Write(chest.x);
            writer.Write(chest.y);
            writer.Write(chest.name);
            foreach (Item item in chest.item)
            {
                writer.Write(item.IsAir ? 0 : item.netID);
                if (item.IsAir) continue;
                writer.Write(item.stack);
                writer.Write(item.prefix);
            }
        }
        foreach (Sign sign in Main.sign.Where(sign => sign != null).OrderBy(sign => (sign.x, sign.y)))
        {
            writer.Write(sign.x);
            writer.Write(sign.y);
            writer.Write(sign.text);
        }
        hash.AppendData(identity.GetBuffer().AsSpan(0, (int)identity.Length));

        const int bytesPerTile = 15;
        byte[] column = new byte[Main.maxTilesY * bytesPerTile];
        for (int x = 0; x < Main.maxTilesX; x++)
        {
            for (int y = 0; y < Main.maxTilesY; y++)
            {
                Tile tile = Main.tile[x, y];
                var bytes = column.AsSpan(y * bytesPerTile, bytesPerTile);
                bool framed = tile.HasTile && Main.tileFrameImportant[tile.TileType];
                BinaryPrimitives.WriteUInt16LittleEndian(bytes, tile.HasTile ? tile.TileType : ushort.MaxValue);
                BinaryPrimitives.WriteUInt16LittleEndian(bytes[2..], tile.WallType);
                BinaryPrimitives.WriteInt16LittleEndian(bytes[4..], framed ? tile.TileFrameX : (short)0);
                BinaryPrimitives.WriteInt16LittleEndian(bytes[6..], framed ? tile.TileFrameY : (short)0);
                bytes[8] = tile.LiquidAmount;
                bytes[9] = tile.LiquidAmount == 0 ? (byte)0 : (byte)tile.LiquidType;
                bytes[10] = tile.HasTile ? tile.TileColor : (byte)0;
                bytes[11] = tile.WallType != 0 ? tile.WallColor : (byte)0;
                bytes[12] = tile.HasTile && (Main.tileSolid[tile.TileType] || TileID.Sets.NonSolidSaveSlopes[tile.TileType])
                    ? (byte)tile.BlockType : (byte)0;
                bytes[13] = (byte)((tile.RedWire ? 1 : 0) | (tile.BlueWire ? 2 : 0) |
                    (tile.GreenWire ? 4 : 0) | (tile.YellowWire ? 8 : 0) |
                    (tile.HasActuator ? 16 : 0) | (tile.IsActuated ? 32 : 0));
                bytes[14] = (byte)((tile.IsTileInvisible ? 1 : 0) | (tile.IsTileFullbright ? 2 : 0) |
                    (tile.IsWallInvisible ? 4 : 0) | (tile.IsWallFullbright ? 8 : 0));
            }
            hash.AppendData(column);
        }
        return Convert.ToHexString(hash.GetHashAndReset()).ToLowerInvariant();
    }

    private bool WithinRun(string path) => SamePath(Path.GetDirectoryName(path), Path.GetDirectoryName(request.Save));

    private static bool SamePath(string first, string second) => !string.IsNullOrEmpty(first) &&
        !string.IsNullOrEmpty(second) && string.Equals(Path.GetFullPath(first), Path.GetFullPath(second),
            OperatingSystem.IsWindows() ? StringComparison.OrdinalIgnoreCase : StringComparison.Ordinal);

    private static void UnexpectedPreload() => Fail(new InvalidOperationException("Native world edit did not reach pre-settle load"));

    private static void Fail(Exception error)
    {
        Console.Error.WriteLine(error);
        Console.Error.Flush();
        Environment.Exit(42);
    }
}
