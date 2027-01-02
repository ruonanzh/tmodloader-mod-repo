using System;
using System.IO;
using System.Linq;
using System.Text.Json;
using System.Text.Json.Nodes;
using LabTick;
using Terraria;
using Terraria.IO;
using Terraria.ModLoader;
using Terraria.ModLoader.IO;
using Loader = Terraria.ModLoader.ModLoader;

namespace LabWorld;

public sealed class LabWorld : Mod { }

internal sealed class GenerationRequest
{
    public GenerationRequest() { }
    public string Run { get; init; }
    public string Save { get; init; }
    public string World { get; init; }
    public string Capture { get; init; }
    public string TmlVersion { get; init; }
    public string Target { get; init; }
    public string Name { get; init; }
    public string SeedText { get; init; }
    public int Width { get; init; }
    public int Height { get; init; }
    public int Mode { get; init; }
    public int Evil { get; init; }
}

public sealed class GenerationSystem : ModSystem
{
    private GenerationRequest request;
    private int? seed;
    private bool loaded;

    public override void Load()
    {
        string file = Environment.GetEnvironmentVariable("TERRA_WORLD_REQUEST");
        if (string.IsNullOrEmpty(file)) return;
        request = JsonSerializer.Deserialize<GenerationRequest>(File.ReadAllText(file));
        Require(Main.dedServ && SamePath(Program.SavePath, request.Save) &&
            SamePath(Loader.ModPath, Path.Combine(request.Save, "Mods")), "Save isolation mismatch");
        Require(SamePath(Main.WorldPath, Path.GetDirectoryName(request.World)) &&
            SamePath(Main.worldPathName, request.World) && !Main.ActiveWorldFileData.IsCloudSave,
            "World path isolation mismatch");
        Require(Program.LaunchParameters.TryGetValue("-ip", out string ip) &&
            ip == "127.0.0.1" && !Netplay.UseUPNP, "Expected loopback-only server options");
        Require(BuildInfo.tMLVersion.ToString() == request.TmlVersion, "Loader version mismatch");
        Main.OnEnginePreload += CaptureAndExit;
    }

    public override void Unload() => Main.OnEnginePreload -= CaptureAndExit;

    public override void PreWorldGen()
    {
        if (request == null) return;
        Require(seed == null, "World generation ran twice");
        Require(SamePath(Main.worldPathName, request.World) && !Main.ActiveWorldFileData.IsCloudSave,
            "World path isolation mismatch");
        Require(Main.ActiveWorldFileData.SeedText == request.SeedText, "Seed text mismatch before generation");
        Require(Main.maxTilesX == request.Width && Main.maxTilesY == request.Height &&
            Main.GameMode == request.Mode, "Size or difficulty mismatch before generation");
        var expected = request.Target == null ? new[] { "LabWorld", "ModLoader" }
            : new[] { "LabWorld", "ModLoader", request.Target };
        Require(Loader.Mods.Select(m => m.Name).OrderBy(n => n, StringComparer.Ordinal)
            .SequenceEqual(expected.OrderBy(n => n, StringComparer.Ordinal)), "Unexpected loaded mods");
        Require(Loader.Mods.Where(m => m.Name != "ModLoader")
            .All(m => m.TModLoaderVersion.ToString() == request.TmlVersion), "Mod loader version mismatch");
        seed = Main.ActiveWorldFileData.Seed;
        // The dedicated-server config has no evil option. The Reset pass reads this value.
        WorldGen.WorldGenParam_Evil = request.Evil;
    }

    public override void PostWorldLoad() => loaded = request != null;

    private void CaptureAndExit()
    {
        try
        {
            Require(seed.HasValue && loaded && WorldGen.loadSuccess && !WorldGen.loadFailed,
                "Native generation or world reload failed");
            Require(!Netplay.HasClients && Main.player.All(p => p == null || !p.active), "Player joined generation server");
            Require(SamePath(Main.worldPathName, request.World) && Main.worldName == request.Name &&
                Main.ActiveWorldFileData.Seed == seed.Value && Main.ActiveWorldFileData.SeedText == request.SeedText &&
                Main.GameMode == request.Mode && Main.maxTilesX == request.Width && Main.maxTilesY == request.Height,
                "Loaded world differs from request");
            Require(request.Evil == -1 || WorldGen.crimson == (request.Evil == 1), "Generated evil conflicts with request");
            CleanSaveHeader();
            var snapshot = JsonSerializer.SerializeToNode(WorldSnapshot.Capture(request.Run)).AsObject();
            snapshot["seedText"] = Main.ActiveWorldFileData.SeedText;
            if (request.Target != null)
            {
                var target = Loader.GetMod(request.Target);
                snapshot["targetVersion"] = target.Version.ToString();
                if (TerrainRegistry.Capture(target) is { } terrain) snapshot["terrain"] = terrain;
            }
            snapshot["tmlVersion"] = BuildInfo.tMLVersion.ToString();
            snapshot["gameVersion"] = Main.versionNumber.TrimStart('v');
            Survey.Capture(request.Capture);
            File.WriteAllText(Path.Combine(request.Capture, "snapshot.json"), snapshot.ToJsonString());
            Console.Out.Flush();
            // Native auto-create has saved both files and successfully reloaded them. Exit before StartServer.
            Environment.Exit(0);
        }
        catch (Exception error)
        {
            Console.Error.WriteLine(error);
            Console.Error.Flush();
            Environment.Exit(42);
        }
    }

    private void CheckWorld(WorldFileData saved)
    {
        Require(saved != null && saved.IsValid && !saved.IsCloudSave && saved.HasValidSeed &&
            saved.Name == request.Name && saved.Seed == seed.Value && saved.SeedText == request.SeedText &&
            saved.WorldSizeX == request.Width && saved.WorldSizeY == request.Height && saved.GameMode == request.Mode,
            "Native save metadata differs from request");
        Require(request.Evil == -1 || saved.HasCrimson == (request.Evil == 1),
            "Saved evil conflicts with request");
        Require(saved.HasCrimson == WorldGen.crimson, "Saved evil differs from loaded world");
    }

    private void CleanSaveHeader()
    {
        string path = Path.ChangeExtension(request.World, ".twld");
        TagCompound data = TagIO.FromFile(path);
        TagCompound header = data.GetCompound("0header");
        var used = header.GetList<string>("usedMods");
        TagCompound generated = header.GetCompound("generatedWithMods");
        Require(generated.Remove("LabWorld") && used.Contains("LabWorld"), "Generation metadata missing");
        Require(header.GetCompound("saveModDataErrors").Count == 0, "A mod failed to save world data");
        Require(!data.GetList<TagCompound>("modData").Any(tag => tag.GetString("mod") == "LabWorld") &&
            !header.GetCompound("modHeaders").Any(tag => tag.Key.StartsWith("LabWorld/", StringComparison.Ordinal)),
            "Probe added world data");
        var actual = used.Where(n => n != "LabWorld").ToList();
        Require(request.Target == null ? actual.Count == 0 : actual.SequenceEqual(new[] { request.Target }),
            "Saved mod list differs from request");
        header["usedMods"] = actual;
        string temp = path + ".tmp";
        TagIO.ToFile(data, temp);
        File.Move(temp, path, overwrite: true);
        WorldFileData saved = WorldFile.GetAllMetadata(request.World, cloudSave: false);
        CheckWorld(saved);
        Require(!saved.TryGetModVersionGeneratedWith("LabWorld", out _), "Saved probe provenance");
        if (request.Target != null)
            Require(saved.TryGetModVersionGeneratedWith(request.Target, out Version version) &&
                version == Loader.GetMod(request.Target).Version, "Saved target version mismatch");
    }

    private static bool SamePath(string actual, string expected) => actual != null &&
        string.Equals(Path.GetFullPath(actual), expected,
            OperatingSystem.IsWindows() ? StringComparison.OrdinalIgnoreCase : StringComparison.Ordinal);

    private static void Require(bool condition, string message)
    {
        if (!condition) throw new InvalidOperationException(message);
    }
}
