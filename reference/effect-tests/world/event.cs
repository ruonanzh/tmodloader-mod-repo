#nullable enable
using System;
using Terraria;
using Terraria.ModLoader;

namespace LabEffect;

// Example. Adapt the setup and assertions to the requested effect.
public sealed class EventTest : IEffectTest
{
    public object Run(Mod? target)
    {
        var system = target!.Find<ModSystem>("RainWatch");
        var player = new Player();
        int Limit(bool day, bool rain)
        {
            Main.dayTime = day;
            Main.raining = rain;
            system.PostUpdateWorld();
            int rate = 600, limit = 5;
            NPCLoader.EditSpawnRate(player, ref rate, ref limit);
            return limit;
        }

        bool oldDay = Main.dayTime, oldRain = Main.raining;
        try
        {
            int day = Limit(true, true), night = Limit(false, true);
            int repeated = Limit(false, true), clear = Limit(false, false);
            if (day != 5 || night != 7 || repeated != 7 || clear != 5)
                throw new Exception("Expected two extra spawn slots only on rainy nights.");
            return new { day, night, repeated, clear };
        }
        finally { Limit(oldDay, oldRain); }
    }
}
