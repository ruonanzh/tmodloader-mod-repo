#nullable enable
using System;
using Terraria;
using Terraria.ModLoader;

namespace LabEffect;

// Example only. Adapt the content names and checks to the requested behavior.
public sealed class VisualEffectsTest : IEffectTest
{
    public object Run(Mod? target)
    {
        if (target == null)
            throw new Exception("Load the example mod first.");

        // ModDust loads only on clients. Exercise the pure frame logic without a renderer.
        var type = target.Code.GetType("Examples.Spark", throwOnError: true)!;
        var effect = (ModDust)Activator.CreateInstance(type)!;
        var dust = new Dust { active = true };
        effect.OnSpawn(dust);
        for (int tick = 0; tick < 12; tick++)
        {
            if (effect.Update(dust) || !dust.active || dust.frame.Y != tick / 4 * 10 ||
                dust.frame.Width != 8 || dust.frame.Height != 8)
                throw new Exception($"Unexpected particle frame at tick {tick}.");
        }
        effect.Update(dust);
        if (dust.active)
            throw new Exception("The particle did not expire.");
        return new { frames = 3, ticks = 12 };
    }
}
