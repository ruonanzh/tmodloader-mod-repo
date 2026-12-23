#nullable enable
using System;
using Terraria;
using Terraria.ModLoader;
using Terraria.ModLoader.Config;

namespace LabEffect;

// Example only. Adapt the content names and checks to the requested behavior.
public sealed class ConfigTest : IEffectTest
{
    public object Run(Mod? target)
    {
        if (target == null)
            throw new Exception("Load the example mod first.");

        var config = target.GetConfig("TravelSettings");
        var field = config.GetType().GetField("ExtraSpeed");
        int? speed = (int?)field?.GetValue(config);
        if (config.Mode != ConfigScope.ServerSide || speed != 2)
            throw new Exception("Expected a shared default speed of 2 in a fresh profile.");
        return new { scope = config.Mode.ToString(), speed };
    }
}
