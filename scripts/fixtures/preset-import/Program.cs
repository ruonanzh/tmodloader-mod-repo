using System;
using System.Collections.Generic;
using System.IO;
using Terraria.ModLoader;

internal static class Program
{
    private static void Main(string[] args)
    {
        var worlds = Terraria.Main.WorldPath = Path.Combine(args[0], "Worlds");
        var players = Terraria.Main.PlayerPath = Path.Combine(args[0], "Players");
        var importer = new AutoPresetImport();
        var assets = importer.Mod.Assets;
        assets["Presets/Worlds/cove.wld"] = new byte[] { 1 };
        assets["Presets/Worlds/cove.twld"] = new byte[] { 2 };
        assets["Presets/Players/scout.plr"] = new byte[] { 3 };
        assets["Presets/Players/scout.tplr"] = new byte[] { 4 };
        assets["Presets/Worlds/incomplete.wld"] = new byte[] { 5 };
        assets["Presets/Worlds/nested/save.wld"] = new byte[] { 6 };
        assets["Presets/Worlds/nested/save.twld"] = new byte[] { 7 };

        Terraria.Main.dedServ = true;
        importer.PostSetupContent();
        Require(!Directory.Exists(worlds) && !Directory.Exists(players), "server imported saves");
        Terraria.Main.dedServ = false;
        importer.PostSetupContent();

        var world = Path.Combine(worlds, "Example_cove.wld");
        var worldSidecar = Path.ChangeExtension(world, ".twld");
        var player = Path.Combine(players, "Example_scout.plr");
        var playerSidecar = Path.ChangeExtension(player, ".tplr");
        Expect(world, 1);
        Expect(worldSidecar, 2);
        Expect(player, 3);
        Expect(playerSidecar, 4);
        Require(Directory.GetFileSystemEntries(worlds).Length == 2, "unexpected world output");

        File.WriteAllBytes(world, new byte[] { 8 });
        File.Delete(worldSidecar);
        File.Delete(player);
        File.WriteAllBytes(playerSidecar, new byte[] { 9 });
        importer.PostSetupContent();
        Expect(world, 8);
        Expect(playerSidecar, 9);
        Require(!File.Exists(worldSidecar) && !File.Exists(player), "an existing half was supplemented");

        File.Delete(world);
        Directory.CreateDirectory(world);
        importer.PostSetupContent();
        Require(Directory.GetFileSystemEntries(worlds).Length == 1, "a failed import left files behind");
        Directory.Delete(world);
        File.Delete(playerSidecar);
        importer.PostSetupContent();
        Expect(world, 1);
        Expect(worldSidecar, 2);
        Expect(player, 3);
        Expect(playerSidecar, 4);
    }

    private static void Expect(string path, byte value)
    {
        var contents = File.ReadAllBytes(path);
        Require(contents.Length == 1 && contents[0] == value, "unexpected contents: " + path);
    }

    private static void Require(bool condition, string message)
    {
        if (!condition)
            throw new InvalidOperationException(message);
    }
}

namespace Terraria
{
    internal static class Main
    {
        public static bool dedServ;
        public static string WorldPath = "";
        public static string PlayerPath = "";
    }
}

namespace Terraria.ModLoader
{
    public class ModSystem
    {
        public Mod Mod { get; } = new();
        public virtual void PostSetupContent() { }
    }

    public class Mod
    {
        public string Name => "Example";
        public Dictionary<string, byte[]> Assets { get; } = new();
        public IEnumerable<string> GetFileNames() => Assets.Keys;
        public byte[]? GetFileBytes(string asset) => Assets.GetValueOrDefault(asset);
        public Logger Logger { get; } = new();
    }

    public class Logger
    {
        public void Info(string message) { }
        public void Warn(string message) { }
    }
}
