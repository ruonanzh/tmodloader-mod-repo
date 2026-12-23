#nullable enable
using System;
using System.IO;
using System.Linq;
using System.Text.Json;
using Terraria;
using Terraria.ModLoader;

namespace LabEffect;

public interface IEffectTest
{
    object Run(Mod? target);
}

public interface IWorldTest
{
    object Run(Mod? target, bool reloaded);
}

public sealed class LabEffect : Mod { }

public sealed class EffectSystem : ModSystem
{
    internal static Action? RunWorld;

    public override void PostSetupRecipes()
    {
        var run = Environment.GetEnvironmentVariable("TERRA_PROBE_RUN");
        if (!Main.dedServ || string.IsNullOrEmpty(run)) return;

        var save = Path.GetFullPath(Terraria.Program.SavePath);
        var mods = Path.GetFullPath(Terraria.ModLoader.ModLoader.ModPath);
        if (save != Environment.GetEnvironmentVariable("TERRA_PROBE_ROOT") ||
            mods != Path.Combine(save, "Mods"))
            throw new InvalidOperationException("Unexpected test directories.");

        var name = Environment.GetEnvironmentVariable("TERRA_TARGET") ?? "";
        var file = Environment.GetEnvironmentVariable("TERRA_EFFECT_FILE")!;
        var loaded = Terraria.ModLoader.ModLoader.Mods.Select(m => m.Name).ToArray();
        string? error = null;
        object? result = null;
        void Record()
        {
            var data = new { run, name, file, loaded, ok = error == null, result, error };
            File.WriteAllText(Path.Combine(save, "observed.json"), JsonSerializer.Serialize(data));
        }

        try
        {
            var target = name == "" ? null :
                Terraria.ModLoader.ModLoader.Mods.Single(m => m.Name == name);
            var testName = Path.GetFileNameWithoutExtension(file).Replace("-", "") + "Test";
            var type = typeof(LabEffect).Assembly.GetTypes().SingleOrDefault(t =>
                (typeof(IEffectTest).IsAssignableFrom(t) || typeof(IWorldTest).IsAssignableFrom(t)) &&
                string.Equals(t.Name, testName, StringComparison.OrdinalIgnoreCase));
            if (type == null) throw new Exception($"Expected an IEffectTest or IWorldTest class named {testName}.");
            var test = Activator.CreateInstance(type)!;
            if (test is IWorldTest world)
            {
                RunWorld = () =>
                {
                    try { result = world.Run(target, Environment.GetEnvironmentVariable("TERRA_RELOADED") == "1"); }
                    catch (Exception e) { error = e.ToString(); }
                    Record();
                };
                return;
            }
            result = ((IEffectTest)test).Run(target) ?? throw new Exception("Missing test result.");
        }
        catch (Exception e)
        {
            error = e.ToString();
        }
        Record();
        Environment.Exit(0);
    }
}
